# Marrow Light

A twelve-minute interactive radio drama in two parts, played on a marine-band dial.

**Play it:** https://kaushik-srinivasan.github.io/marrow-light/

You are the relief keeper at Marrow Light on the worst night of the year. Turn the dial to find voices in the
static, answer them, and decide where a single lamp points. Every transmission burns the generator. Then the generator dies, and the night is only half over: a hand crank, a lamp that can only flash, one lifeboat with one run, and a log to write before dawn. Six endings to the storm, five to the log.

In part two, messages that arrive by teleprinter are read back aloud by one plain voice.

## Three to five minutes: what to try
1. Press Begin. The shore keeper is already talking. Slide the dial right (or press `]`) to find the sinking trawler, then the ferry.
2. Answer one of them. Watch the generator gauge and the lamp: every reply burns fuel and the beam shortens.
3. Tell the ferry to hold offshore, then send the trawler through the South Gap with the lamp on it. Something happens to the ferry while she waits.
4. Slide to the very bottom of the dial. There is a fourth signal nobody told you about. Put the lamp on her.
5. Let the night end. The morning log says who came home; the endings map shows what you have not seen. Part two (the hand crank and the lifeboat) follows on.
No route saves everyone: that is the game.

**Only three minutes?** Press SHORT WATCH on the title. It skips the storm, settled as if nobody answered the radio (the trawler lost and her crew in a raft, a man overboard, a child on the south marker), and starts at part two: the hand crank, one lifeboat with one run, and the log. The full game is the Begin button.

## Answer the radio out loud (Chrome)
When replies appear, hold `V` (or the blue button) and say one. Exactly what happens:
- Your browser's built-in speech recognition turns your voice into text. The game stores nothing.
- The game matches your words to the nearest reply on screen by the words they share. The key words are enough
  ("south gap, lamp's on it"); it does not understand free speech and uses no language model.
- It also labels how you said it, by simple rules: **urgent** if you spoke fast or used words like "now" or "hurry",
  **not quite true** if you claimed the lamp is on a side it is not on (or that the lifeboat is out when it is not),
  otherwise **calm**. The person on the other end answers that: the ferry captain gives a steady voice more time and
  trusts you less after a lie.
- If it cannot tell which reply you meant, it says so and the buttons still work.

## How it was made
Directed by Kaushik Srinivasan, who set the direction and made the calls. The pieces were produced with these tools:
- **Voices:** the five characters are ElevenLabs text-to-speech voices, played through a radio effect built in the browser. Teleprinter messages are read back by one open-source voice (Kokoro).
- **Pictures:** portraits, scene paintings, cut-in frames and the cut-out rocks and boats were generated with Google Gemini. The lamp beam, sea, rain and all movement are drawn live by the game's code.
- **Code and script drafts:** written with an AI coding assistant, then tested by scripts that play every route (`tools/prove.mjs`: no night ends with nothing lost).
- **Music:** not recorded and not AI; the game synthesises it as you play. Sea, rain and generator sounds are CC0 field recordings.
- **Speaking a reply:** your browser's speech recognition hears the words; the game matches them to the nearest reply by shared words.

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
- `tools/reset_batch.py` - optional: voices remaining lines with ElevenLabs once monthly free credits reset
- `tools/prove.mjs` - exhaustive search of both halves of the night: proves no run of the game loses nothing

## Credits
Directed by Kaushik Srinivasan. Code written with an AI coding assistant; voices and sound by ElevenLabs (elevenlabs.io).

Voices: ElevenLabs text-to-speech (Multilingual v2, and Eleven v3 with audio tags for the peak lines). Storm bed and ship horn: ElevenLabs Sound Effects.
Teleprinter read-back voice (`audio/rd/`): Kokoro-82M, an open-source text-to-speech model (Apache-2.0), run locally.
Sea, rain and generator recordings: Joseph Sardin, BigSoundBank.com (CC0 public domain), trimmed and looped.
Music: an adaptive score synthesised in the browser by the game's own code (no samples, no music files).
Character portraits, scene paintings and the painted frames of the cut-ins, a sky-and-sea backdrop, the title image, and cut-out rocks and boats (ferry, trawler, lifeboat, raft, yacht) for the storm window (`art/`, 21 images): AI-generated with Google Gemini image generation in Google AI Studio, then cropped and resized. The lamp beam, moving sea, rain, lights and all motion in the storm scene, and over the cut-ins, are drawn in code.
