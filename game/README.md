# DOTFALL

A browser-native slingshot/pinball puzzle. Pull distance sets speed; angle, gravity, rails, and bumpers determine the landing. Connect straight runs of four or more and collect six of each color within sixteen shots. A physical miss spends a shot and advances the queue.

The latest user feedback replaces the first version's direct column picker and flat characters with real trajectories and a generated, DOT-inspired plush cast. The literal puzzle board, queue, finite reserves, and cascade rules remain intact. There is no destination preview or route special-casing in the game.

The original soundtrack, **Little Orbit**, is a complete 16-bar composition at 104 BPM. Its packaged MP3 starts on Play or Play music, routes through one live audio context, and is louder than the first version. The top-right button toggles Pause music / Play music and stays in sync with the bottom Music on/off control. Playback status follows the actual media element and audio context. An explicit retry handles browser playback denial; HTML media playback also works when Web Audio is unavailable.

## Run and test

```sh
npm ci
npm test
npm run dev
```

`npm test` compiles TypeScript, builds static output, and runs seventeen rules/physics tests. The local server serves `dist/` at http://127.0.0.1:4173/.

`npm run build` also produces `artifacts/Dotfall-review.html`, a self-contained playable copy with embedded music and art. The app has no runtime package dependencies, application backend, storage, or AI calls. Its media assets are bundled locally.

The browser checks are `tests/browser-smoke.mjs`, `tests/review-check.mjs`, and `tests/audio-check.mjs`, and `tests/music-toggle-check.mjs`. They use this environment's Chromium and Playwright installation; change those paths to rerun elsewhere. Run them against the local server after building.

## Source

- `src/engine.ts`: pure cascade rules, literal level data, immutable animation frames, and physical-miss handling.
- `src/physics.ts`: deterministic cell-coordinate trajectories and collisions, independent of screen size.
- `src/main.ts`: real mouse/touch sling, angle/power sliders, keyboard controls, round state, and cancellation of stale animations.
- `src/dotling.ts` and `src/dotfall-plush-atlas.png`: generated plush character atlas rendered through SVG viewports. These are DOT-inspired characters, not official OpenAI assets.
- `src/audio.ts`: original composition and playback/effects controls; `src/little-orbit.mp3` is its normalized audio export.

Sites uses the supported static path (`static.directory: dist`). The plugin's starter/workflow scripts were unavailable in this cloud workspace, so the site retains its plain TypeScript/CSS architecture. Its native Sites source remote is separate from GitHub. The pre-existing `/workspace/Dotfall` repository remains untouched.

The user explicitly authorized deploying and testing the website. The user later explicitly authorized public access for the ChatGPT Sites entry; the live site is public. See REVIEW.md and the JSON artifacts for current validation.
