# DOTFALL

Five deterministic slingshot puzzle rooms with a plush cast and the original **Little Orbit** soundtrack. Pull distance sets speed; angle, gravity, rails, bumpers, and the stacks determine the landing. Connect straight runs of four or more, clear the room's color goals, and earn stars. Bumper hits start a cascade at ×2; rail-only shots start at ×1. Physical misses and full-stack contact spend a shot.

The original game is room 3, **The Rebound Room**, with its board, queue, leftovers, goals, budget, bumpers, and original rules/physics test fixtures preserved. There is no landing preview, randomness, power-up, or modifier system. A faint trace shows only the completed previous shot.

This October 2 update is **published** at [DOTFALL](https://dotfall.tinatsntx.chatgpt.site/), following the owner's subsequent “ship it” instruction. See [RELEASE.md](RELEASE.md) for exact release identifiers and live checks, and [LOCAL_HANDOFF.md](LOCAL_HANDOFF.md) for implementation details and local proof. The owner reports that the side quest is already submitted; do not resubmit it.

## Local play and checks

Use Node 24 or newer:

```sh
npm ci
npm test
npm run dev
```

Open the printed local URL, `http://127.0.0.1:4173/`. With the preview running, run `npm run test:browser` in another terminal. Windows tests use installed Chrome; otherwise install Playwright Chromium or set `DOTFALL_BROWSER` to a Chromium executable.

`npm test` builds TypeScript and the Worker, then runs 35 tests. Browser checks cover desktop mouse, real phone touch, all five room wins, the original 580-point Rebound fixture using direct/rail shots, mobile goals, collision timing, trace retention, cancellation, 320px layout, 200% text, music, authentication return, score removal, assisted rounds, and recovery from network failures.

`npm run build` also creates `artifacts/Dotfall-review.html` with embedded code, music, and art. The standalone copy can play without a server; shared scores and real sign-in require the same-site Worker. Local browser tests serve the standalone file unchanged over HTTP.

## Storage and leaderboard

Stars, local best scores, and unlocks stay in browser storage. The shared leaderboard uses Sites D1, logically bound as `DB` on the existing Site. The server accepts only bounded angle/power records and replays the shared physics and rules; it computes the score itself and saves only a complete unassisted win. One best row is kept per header-derived player email, room, and rules version.

Email is never returned to the page. Public names are first name plus last initial, or `Signed-in player`. Each room shows its top 10, and a signed-in win shows rank. Signed-out play stays open; a win offers ChatGPT sign-in and survives the return via a temporary shot record. Remove my score removes that player's records in all rooms/versions. Site editors can read the database, including player emails.

The three existing `document.modelContext` tools remain room-aware. A tool-fired shot marks the round assisted; no tool submits a score. No ChatGPT plugin or Apps SDK feature was added.

The local preview uses synthetic sign-in and an ignored SQLite database. Production uses Sites' own sign-in routes and trusted identity headers. No separate backend or external database is needed. `npm run db:generate` maintains the checked Drizzle schema-only migrations. The existing Site now serves Worker output with D1 binding `DB` and migrated table `room_scores`, verified through Sites and the live leaderboard endpoint. A public request cannot spoof a signed-in identity. Real ChatGPT sign-in, score submission, and removal still need a signed-in production playthrough; the equivalent local flows pass.

## Source

- `src/engine.ts`: pure straight-line matching, gravity, finite refills, outcomes, and immutable animation frames.
- `src/rooms.ts` / `src/progress.ts`: five authored rooms and browser progress.
- `src/physics.ts` / `src/gameplay.ts`: deterministic cell-coordinate trajectories, timed collisions, and common gameplay scoring.
- `src/main.ts`: mouse/touch sling, keyboard and slider controls, cancellation, room picker, trace, goals, and ranking UI.
- `src/replay.ts` / `src/server.ts` / `src/database.ts`: replay verification, same-site Worker endpoints, and prepared D1 queries.
- `db/schema.ts` / `drizzle/`: leaderboard schema and generated migrations.
- `src/audio.ts`, `src/little-orbit.mp3`, `src/dotling.ts`, and `src/dotfall-plush-atlas.png`: the unchanged soundtrack/audio controls and original DOT-inspired plush cast.

The historical review and video/submission documents remain as the earlier release record. The owner authorized this release with “ship it.” No further Side Quest submission was authorized or performed.
