"""Voices every Part Two line that is still teleprinter text, plus the unvoiced morning-log lines read by Tobias.
Run it after the ElevenLabs free credits reset (about 2026-12-30; check the account page first).

  python tools/reset_batch.py --dry            list the lines, voices and the credit estimate; spends nothing
  python tools/reset_batch.py                  generate everything missing (stops before exceeding --cap)
  python tools/reset_batch.py --only m_bar,t2_close
  python tools/reset_batch.py --cap 6000       hard ceiling on credits for this run (default 6500)

Needs: ELEVENLABS_API_KEY in .elevenlabs.env (key 1), node on PATH, and ffmpeg for level-matching. Set the
environment variable FFMPEG_CMD to a wrapper script if renders must go through one (it is run with bash);
otherwise plain `ffmpeg` is used. Nothing here needs a card.
The game picks the files up through audio/manifest.json; a voiced line stops being a teleprinter line by itself,
and its caption switches to the spoken-case text ("say") that js/story.js already carries.
"""
import json, os, re, subprocess, sys, urllib.request, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VO = os.path.join(ROOT, 'audio', 'vo'); RAW = os.path.join(ROOT, 'audio', 'vo_raw')
MODEL = 'eleven_v3'
VOICE = {   # ElevenLabs default voices (free plan)
    'tob': ('George', 'JBFqnCBsd6RMkjVDRZzb'), 'life': ('Sarah', 'EXAVITQu4vr4xnSDxMaL'), 'hal': ('Daniel', 'onwK4e9ZLuTAKqWW03F9'),
    'ada': ('Alice', 'Xb7hH8MSUJpSbSDYk0k2'), 'raft': ('Alice', 'Xb7hH8MSUJpSbSDYk0k2'), 'nell': ('Jessica', 'cgSgspJ2msm6clMCkdW9'),
    'purser': ('Laura', 'FGY2WhTYpPnrIDTdsKH5'), 'petrel': ('Liam', None),      # Liam's id is looked up at run time
}
TAGS = {    # direction for Eleven v3; everything not listed is read plainly
    't2_set': '[tired, careful]', 't2_log': '[slow, pen scratching]', 't2_vale_reef': '[reading aloud, flat]', 't2_vale_buoy': '[reading aloud, flat]',
    't2_ada': '[reading aloud, then softer]', 't2_close': '[quietly]',
    'm_raft': '[brisk, over engine noise]', 'm_reef': '[dry, exact]', 'm_marker': '[a beat, then urgent]', 'm_mob': '[fast, precise]', 'm_petrel': '[exasperated]',
    'm_go_good': '[engine rising, firm]', 'm_go_blind': '[grim]', 'm_notfound': '[flat, exhausted]', 'm_bar': '[heavily]',
    'v2_call': '[stiff, formal, quieter than before]', 'v2_truth': '[long pause, then smaller]', 'v2_mob': '[clipped, urgent]', 'v2_set': '[a pause, unsure]',
    'p_bryn': '[urgent whisper]', 'a2_afloat_hat': '[exhausted, grinning]', 'a2_afloat_dry': '[exhausted, grinning]', 'a2_search': '[incredulous, then decided]',
    'a2_raft': '[hoarse, calm, counting]', 'y_call': '[young, forced cheer]', 'y_turn': '[relieved, embarrassed]', 'y_stop': '[frightened]',
    'e2_raft_lost': '[heavily]', 'e2_hallam': '[warmly]', 'e2_hold_dawn': '[dry]', 'e2_mob_lost': '[quietly]', 'e2_mob_life': '[with wonder]',
    'e2_t_onerun': '[flat]', 'e2_t_hallam': '[warmly, slow]', 'e2_t_kind': '[rueful]',
}
TARGET_DB = {'tob': -23.0, 'life': -22.0, 'hal': -23.0, 'ada': -21.5, 'raft': -21.5, 'purser': -22.0, 'petrel': -22.0, 'nell': -21.5}

def args(flag, default=None):
    return sys.argv[sys.argv.index(flag) + 1] if flag in sys.argv else default

def story_lines():
    js = "const S=require(%s);console.log(JSON.stringify(S.allLines()))" % json.dumps(os.path.join(ROOT, 'js', 'story.js'))
    return json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)

def key():
    for ln in open(os.path.join(ROOT, '.elevenlabs.env'), encoding='utf-8'):
        if ln.startswith('ELEVENLABS_API_KEY='): return ln.split('=', 1)[1].strip()
    sys.exit('no key in .elevenlabs.env')

def main():
    manifest_path = os.path.join(ROOT, 'audio', 'manifest.json'); manifest = json.load(open(manifest_path))
    only = set((args('--only') or '').split(',')) - {''}
    todo = []
    for l in story_lines():
        if l['id'] in manifest['vo'] or (only and l['id'] not in only): continue
        who = l.get('who') if l.get('who') in VOICE else l['st']
        spoken = l.get('say') or l['text']
        tagged = (TAGS.get(l['id'], '') + ' ' + spoken).strip()
        todo.append({'id': l['id'], 'who': who, 'voice': VOICE[who][0], 'text': tagged, 'cost': len(tagged)})
    total = sum(t['cost'] for t in todo); cap = int(args('--cap', '6500'))
    print('%d lines to voice, about %d credits (characters incl. tags), cap %d' % (len(todo), total, cap))
    for t in todo: print('  %-15s %-8s %4d  %s' % (t['id'], t['voice'], t['cost'], t['text'][:86]))
    if '--dry' in sys.argv: return
    if total > cap: sys.exit('Estimate is over the cap. Raise --cap only if the account page shows enough free credits. Nothing generated.')
    k = key(); hdr = {'xi-api-key': k, 'content-type': 'application/json'}
    if VOICE['petrel'][1] is None:      # look Liam up among the default voices
        vs = json.loads(urllib.request.urlopen(urllib.request.Request('https://api.elevenlabs.io/v1/voices', headers=hdr)).read())['voices']
        liam = next((v['voice_id'] for v in vs if v['name'].lower().startswith('liam')), None)
        if not liam: sys.exit('voice Liam not found: choose another young male voice in VOICE["petrel"]')
        VOICE['petrel'] = ('Liam', liam)
    os.makedirs(RAW, exist_ok=True); spent = 0; texts = {}
    for t in todo:
        out = os.path.join(RAW, t['id'] + '.mp3')
        if not os.path.exists(out):
            if spent + t['cost'] > cap: print('STOP before %s: cap reached' % t['id']); break
            body = json.dumps({'text': t['text'], 'model_id': MODEL, 'voice_settings': {'stability': 0.5}}).encode()
            req = urllib.request.Request('https://api.elevenlabs.io/v1/text-to-speech/%s?output_format=mp3_44100_128' % VOICE[t['who']][1], data=body, headers=hdr)
            try:
                r = urllib.request.urlopen(req); open(out, 'wb').write(r.read()); c = int(r.headers.get('character-cost') or t['cost']); spent += c; print('ok   %-15s %d credits' % (t['id'], c))
            except urllib.error.HTTPError as e:
                print('FAIL %-15s %s %s' % (t['id'], e.code, e.read()[:200])); break       # quota or permission: stop, never retry blindly
        texts[t['id']] = t['text']
        # level-match into audio/vo
        safe = ['bash', os.environ['FFMPEG_CMD']] if os.environ.get('FFMPEG_CMD') else ['ffmpeg']
        e = subprocess.run(safe + ['-hide_banner', '-i', out, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
        m1 = re.search(r'mean_volume: ([-\d.]+)', e); m2 = re.search(r'max_volume: ([-\d.]+)', e)
        if not m1: print('     (could not measure %s; copy it by hand)' % t['id']); continue
        g = min(TARGET_DB.get(t['who'], -22.0) - float(m1[1]), -1.0 - float(m2[1]))
        subprocess.run(safe + ['-hide_banner', '-loglevel', 'error', '-y', '-i', out, '-af', 'volume=%.1fdB' % g, '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', os.path.join(VO, t['id'] + '.mp3')])
    manifest['vo'] = sorted(os.path.basename(x)[:-4] for x in glob.glob(os.path.join(VO, '*.mp3')))
    json.dump(manifest, open(manifest_path, 'w'))
    pp = os.path.join(ROOT, 'proof', 'v3_texts.json')
    if os.path.exists(pp): d = json.load(open(pp)); d.update(texts); json.dump(d, open(pp, 'w'), indent=1)
    print('credits spent this run: %d. Voice files in the manifest: %d. Now run tools/smoke.mjs and tools/sim.mjs, play it, and redeploy.' % (spent, len(manifest['vo'])))

if __name__ == '__main__':
    main()
