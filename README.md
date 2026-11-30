# Marrow Light

A twelve-minute interactive radio drama in two parts, played on a marine-band dial.

**Play it:** https://kaushik-srinivasan.github.io/marrow-light/

You are the relief keeper at Marrow Light on the worst night of the year. Turn the dial to find voices in the
static, answer them, and decide where a single lamp points. Every transmission burns the generator. Then the generator dies, and the night is only half over: a hand crank, a lamp that can only flash, one lifeboat with one run, and a log to write before dawn. Six endings to the storm, five to the log.

Lines that do not have a recorded voice yet arrive by teleprinter.

## Controls
- Drag the dial, or use the arrow keys (Shift for fine tuning)
- Click a reply, or press 1-3
- L or the lamp buttons swing the lamp north or south
- Space skips a line, M mutes

Headphones recommended. Contains flashing light (lightning; there is a "reduce flashes" option) and people in peril at sea.

## Run locally
Static files, no build step. From this folder: `python -m http.server 8000` then open http://127.0.0.1:8000/

## How it is made
- `js/story.js` - the story graph and rules (pure logic)
- `js/audio.js` - radio chain, static, storm and music in WebAudio
- `js/scene.js` - the view from the lantern room: storm, sea, rocks, vessels and lamp, all illustrated in code
- `js/portraits.js` - the character cards and station panels (painted images from `art/`, with coded drawings as fallback)
- `js/main.js` - game loop and interface
- `tools/sim.mjs` - 60,000 randomised playthroughs: no stuck states, every ending and every line reachable
- `tools/smoke.mjs` - runs the real game loop headless against a stub DOM
- `tools/gen_voices.mjs` - the script that generated the voice lines and sound effects
- `tools/reset_batch.py` - voices the remaining Part Two lines once the monthly free credits reset

## Credits
Created by Kaushik Srinivasan. Code written with an AI coding assistant; voices and sound by ElevenLabs (elevenlabs.io).

Voices: ElevenLabs text-to-speech (Multilingual v2, and Eleven v3 with audio tags for the peak lines). Storm bed and ship horn: ElevenLabs Sound Effects.
Sea, rain and generator recordings: Joseph Sardin, BigSoundBank.com (CC0 public domain), trimmed and looped.
Music: a short motif synthesised in the browser by the game's own code (no samples, no music files).
Character portraits and scene paintings (`art/`): AI-generated with Google Gemini image generation in Google AI Studio, then cropped and resized. The storm scene itself is drawn in code.
