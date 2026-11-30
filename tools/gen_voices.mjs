// Generates every voiced line (and optional sound effects) with the ElevenLabs API and
// writes audio/vo/<id>.mp3 + audio/manifest.json. The game picks them up automatically.
//
//   set ELEVENLABS_API_KEY=...            (free-tier key works; never commit it)
//   node tools/gen_voices.mjs --dry       (list lines + character count, no API calls)
//   node tools/gen_voices.mjs             (voices only, skips files that already exist)
//   node tools/gen_voices.mjs --sfx       (also storm bed + ship horn via Sound Effects)
//   node tools/gen_voices.mjs --only a_call,h_call --force   (redo specific lines)
//
// Budget: ~7,000 characters of speech. Free tier is 10,000 credits a month.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const Story = require('../js/story.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = f => args.includes(f);
const opt = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const KEY = process.env.ELEVENLABS_API_KEY;
const MODEL = process.env.ELEVEN_MODEL || 'eleven_multilingual_v2';
const API = 'https://api.elevenlabs.io/v1';

// Preferred default-library voices per character (first one found on the account wins).
// Override with tools/voices.json: {"tob":"<voice_id>","ada":"<voice_id>","hal":"<voice_id>","nell":"<voice_id>"}
const CAST = {
  tob:  { names: ['George', 'Bill', 'Clyde'],      settings: { stability: 0.42, similarity_boost: 0.8, style: 0.35 } },
  ada:  { names: ['Alice', 'Charlotte', 'Matilda'], settings: { stability: 0.35, similarity_boost: 0.8, style: 0.45 } },
  hal:  { names: ['Daniel', 'Brian', 'Callum'],     settings: { stability: 0.55, similarity_boost: 0.8, style: 0.25 } },
  nell: { names: ['Lily', 'Jessica', 'Laura'],      settings: { stability: 0.30, similarity_boost: 0.8, style: 0.50 } }
};
const SFX = {
  storm: { text: 'Heavy storm heard from inside a stone lighthouse: muffled wind, rain on glass, distant surf, seamless loop', duration_seconds: 20 },
  horn:  { text: 'A large ship horn in fog, one long low blast that bends flat at the end, distant, ominous', duration_seconds: 4 }
};

const lines = Story.allLines().filter(l => !opt('--only') || opt('--only').split(',').includes(l.id));
const chars = lines.reduce((a, l) => a + l.text.length, 0);
console.log(`${lines.length} lines, ${chars} characters, model ${MODEL}`);
if (flag('--dry')) { for (const l of lines) console.log(`${l.id.padEnd(16)} ${l.st.padEnd(5)} ${l.text}`); process.exit(0); }
if (!KEY) { console.error('Set ELEVENLABS_API_KEY first.'); process.exit(1); }

const H = { 'xi-api-key': KEY, 'content-type': 'application/json' };
async function call(url, body) {
  const r = await fetch(url, { method: 'POST', headers: H, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
  return Buffer.from(await r.arrayBuffer());
}

let voiceIds = {};
const override = path.join(ROOT, 'tools', 'voices.json');
if (fs.existsSync(override)) voiceIds = JSON.parse(fs.readFileSync(override, 'utf8'));
const vr = await fetch(`${API}/voices`, { headers: H });
if (!vr.ok) { console.error('Could not list voices:', vr.status, (await vr.text()).slice(0, 200)); process.exit(1); }
const voices = (await vr.json()).voices || [];
for (const [st, c] of Object.entries(CAST)) {
  if (voiceIds[st]) continue;
  const v = c.names.map(n => voices.find(x => x.name.toLowerCase().startsWith(n.toLowerCase()))).find(Boolean);
  if (!v) { console.error(`No voice found for ${st} (wanted ${c.names.join('/')}). Add it to tools/voices.json.`); process.exit(1); }
  voiceIds[st] = v.voice_id; console.log(`${st}: ${v.name} (${v.voice_id})`);
}

fs.mkdirSync(path.join(ROOT, 'audio', 'vo'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'audio', 'sfx'), { recursive: true });
for (const l of lines) {
  const out = path.join(ROOT, 'audio', 'vo', l.id + '.mp3');
  if (fs.existsSync(out) && !flag('--force')) continue;
  try {
    const buf = await call(`${API}/text-to-speech/${voiceIds[l.st]}?output_format=mp3_44100_128`, { text: l.text, model_id: MODEL, voice_settings: CAST[l.st].settings });
    fs.writeFileSync(out, buf); console.log('ok  ', l.id, buf.length);
  } catch (e) { console.error('FAIL', l.id, e.message); if (/quota|401|payment/i.test(e.message)) break; }
}
if (flag('--sfx')) {
  for (const [k, s] of Object.entries(SFX)) {
    const out = path.join(ROOT, 'audio', 'sfx', k + '.mp3');
    if (fs.existsSync(out) && !flag('--force')) continue;
    try { const buf = await call(`${API}/sound-generation`, { text: s.text, duration_seconds: s.duration_seconds, prompt_influence: 0.4 }); fs.writeFileSync(out, buf); console.log('ok   sfx', k, buf.length); }
    catch (e) { console.error('FAIL sfx', k, e.message); }
  }
}
const ls = d => fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4)) : [];
const manifest = { vo: ls(path.join(ROOT, 'audio', 'vo')), sfx: ls(path.join(ROOT, 'audio', 'sfx')) };
fs.writeFileSync(path.join(ROOT, 'audio', 'manifest.json'), JSON.stringify(manifest));
console.log(`manifest: ${manifest.vo.length}/${Story.allLines().length} voice lines, sfx: ${manifest.sfx.join(',') || 'none'}`);
