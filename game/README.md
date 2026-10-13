# DOTFALL

## Leaderboard and round activity (review change, not published)

Leaderboard is next to Score, with the current room's top three immediately below the board. The full Top 10 opens in a keyboard-accessible dialog on desktop and phones. It can open before play, between shots, and after a round. During a timed round, the dialog displays the remaining time and explicitly keeps aiming time running; browsing and scrolling never grant an extra pause. Flight and cascade timing, scores, rooms, cosmetics and sign-in rules are unchanged.

Round activity is separate from leaderboard eligibility and profile creation. `/api/activity` reports starts and completions for the selected room and current rules version. The first launched shot records a start; the server replays the complete shot sequence to confirm a terminal win or loss before counting a completion. Guest, signed-in, overtime and assisted rounds count. These are recorded rounds, not unique people, profile counts or concurrent users. Offline or blocked requests can be missing. There is no historical backfill.

Only aggregate counts and temporary round receipts are added to the existing Site's D1 database. A receipt stores a SHA-256 hash of a random round capability, its room/rules, initial power, endless seed if applicable, completion flag and expiry. It contains no email, account identifier, IP address, user agent or fingerprint. Capabilities expire after seven days; expired server receipts are deleted on the next accepted start. Counts remain. Completed shot sequences are replayed but not retained by activity. Existing private score/history storage is unchanged.

Retries reuse the round capability. D1 batches atomically gate counter increments on receipt insert/transition, so concurrent requests count once. A bounded, per-round browser outbox survives lost responses, reloads and sign-in, retries on reconnect/every 30 seconds, and does not let one tab erase another tab's pending completion. It keeps at most 20 pending rounds for seven days; failed storage or longer offline use may miss events. Public activity writes require same-origin JSON and strict bounded input; protected score/profile/delete routes retain authentication. This measures client-reported, mechanically checked rounds; it does not establish that a unique human played them or prevent automated new-round submissions.

Migration `0002_flippant_trauma.sql` adds schema only. Sites applies it when a future approved deployment is made. No live migrations, source publication, access changes or new Site were performed for this review. See [COMMUNITY_REVIEW.md](COMMUNITY_REVIEW.md) for validation and deployment handoff.

Seven deterministic pinball puzzle rooms, a new daily room every day, and an endless mode, with a plush cast and the original **Little Orbit** soundtrack. A spring plunger in a lane on the right is the only launcher: pull it back and let go. The farther the pull, the faster the dot leaves the arch over the lane and the farther left it travels before it drops. Connect straight runs of four or more, clear the room's color goals, and earn stars. Bumper hits start a cascade at ×2; rail-only shots start at ×1. Full-stack contact spends a shot.

A shot is one number, the pull, in whole percents. Gentle and medium pulls drop cleanly into one column each, in bands about ten to thirteen percent wide. Only the hardest pulls reach the bumpers (the last room adds one mid-field), where the windows are one or two percent wide: that is the risk taken for the ×2. A dot lands in the column it is over, and a taller neighboring stack acts as a wall, so the flight always ends in the cell where the dot rests.

The original game is room 3, **The Rebound Room**, with its board, queue, leftovers, goals, budget, and original rules test fixtures preserved; the original eight-column route still scores exactly 580. The sling, its angle control, and the old flight physics are gone, so the original physics fixtures no longer apply. In room 1, **The Drop Room**, a gauge beside the plunger marks how far to pull for each column on the current board; it is recomputed whenever the stacks change and stays available on replays to help people get started. Later rooms, Daily, and Endless have no pull guide. There is no trajectory trace, power slider, launch button, power-up, or modifier system. The only randomness is the seed of an endless run; everything after the seed is fixed. The cabinet shows the percent of the current or last pull, and the message line reports where each shot landed. Small dots under each column show the next piece waiting to join it.

## Ways to play

Room 1 introduces the game with three compact, skippable tips: pull/release, straight lines of four matching colors, and clearing every color goal before shots run out. Tips advance after real shots, can also be browsed manually, and never play a shot for the user. Skip/Got it is saved in browser storage; How to play reopens them without resetting the round. They appear only in Room 1, and sit above the board so the plunger and numbers stay visible. Reading the initial tips does not start the aiming clock.

- **Rooms.** Seven authored rooms, each unlocked by winning the one before. Later rooms each add one idea: a mid-field bumper (5), locked dots that unlock on their first match and clear on their second (6), and a bumper that moves between shots (7).
- **Daily.** One room per calendar day, the same for everyone on that date, with its own leaderboard and a streak for consecutive days. Each daily is built from a seed whose clean win was verified ahead of time; there are 90, and they repeat after that.
- **Endless.** A fresh board every run. The queue and refills never run out, and the run ends when a stack reaches the top. It has its own leaderboard and a saved best.

Every room except the first has a lit ring in the field. Sending the dot through its middle pays 25 points, and the ring moves after each shot.

Lifetime stars, from rooms and dailies together, unlock hats for the cast and colors for the cabinet in the Wardrobe. A three-star win, any daily win, and any endless run offer a result card: a picture where the device can share one, and the same result as text everywhere.

Sound and haptics: original layered effects give the plunger spring ticks and a launch twang, bumpers a metallic impact, landings a soft pop, rails a clack, rings and cascades rising chimes, and results a short fanfare or descending cue. Music ducks during key impacts. Music and effects each have their own volume and mute controls. Haptics are independent, with brief pull detents, impact taps, and result patterns on supported phones; the choice is saved on the device. Reduced motion defaults haptics off, with explicit opt-in. Missing or blocked vibration shows unavailable and never interrupts play. iPhone Safari does not support web vibration; physical devices and listening quality still need human acceptance.

Impact feedback: the cast leans toward the dot in flight and hops when a line clears, bumpers kick and nudge the cabinet, the clear that wins a room gets a longer beat, cascade notes climb, and phones that support it vibrate on release, bumper hits, the ring, and clears. Reduced-motion settings turn the movement off. Effects and Haptics have separate toggles.

The October 5 plunger redesign is published. This timer and account-perks update builds on it; see [RELEASE.md](RELEASE.md) for publication evidence. The owner reports that the side quest is already submitted; do not resubmit it. See [LOCAL_HANDOFF.md](LOCAL_HANDOFF.md) for scope, proof, build details, and remaining live verification.

## Aiming time and sign-in perks

Guests can play every mode. Aiming targets are 120 seconds for Rooms 1–2, 100 for Rooms 3–4, 80 for Rooms 5–7, and ten seconds per daily par shot. The clock starts on the first pull and pauses during flight/cascades. Overtime play can still win and unlock rooms; three stars and ranking require finishing within target. Endless stays open. The win panel shows elapsed and target.

Signed-in players get cloud saves for stars/unlocks/bests/streaks/wardrobe, their latest 50 verified results, a Starlight halo, and a Midnight cabinet. Guest progress can be imported explicitly. Each account has its own offline cache, and cloud failures retain progress for retry. Personal saves never establish leaderboard eligibility: the server checks a completed shot-matching clock and replays the run. Rules version `5-timed` isolates timed scores; older score rows remain stored.

See the October 5 timer/perks section of [LOCAL_HANDOFF.md](LOCAL_HANDOFF.md) for current proof and limits.

## Local play and checks

Use Node 24 or newer:

```sh
npm ci
npm test
npm run dev
```

Open the printed local URL, `http://127.0.0.1:4173/`. With the preview running, run `npm run test:browser` in another terminal. Windows tests use installed Chrome; otherwise install Playwright Chromium or set `DOTFALL_BROWSER` to a Chromium executable. Install WebKit with `npx playwright install webkit` for the audio-startup and onboarding checks.

`npm test` builds TypeScript and the Worker, then runs 61 tests. Eight browser checks cover introductory tips and guide isolation, first-touch audio startup, stalled-context/denied-media recovery, WebKit music fallback and touch-click deduplication, sound-effect waveform/output capture, independent mute/volume and haptic controls, unsupported-device fallback, desktop mouse pulls, real touch events on emulated phones, keyboard pulls, all seven room wins, the original 580-point Rebound fixture using clean bumper-free pulls, mobile goals, collision timing, cancellation, the absence of trace lines and bottom launch controls, the plunger gauge, 320px layout, 200% text, music, authentication return, score removal, assisted rounds, and recovery from network failures. Windows WebKit lacks Web Audio, so its audio tests cover HTML music fallback; context/effects fixtures run in Chrome. Physical iPhone output remains a human acceptance check.

`npm run build` also creates `artifacts/Dotfall-review.html` with embedded code, music, and art. The standalone copy can play without a server; shared scores and real sign-in require the same-site Worker. Local browser tests serve the standalone file unchanged over HTTP.

## Storage and leaderboard

Guest stars, local best scores, and unlocks stay in browser storage. Signed-in progress also syncs to the same Site's D1 database. The shared leaderboard uses Sites D1, logically bound as `DB` on the existing Site. The server accepts only bounded power records and replays the shared physics and rules; it computes the score itself and saves only a complete unassisted win. One best row is kept per header-derived player email, room, and rules version. The rules version is now `5-timed`; scores saved under earlier versions stay in the table but are not shown or ranked against. A daily room ranks under its own id (`daily-YYYY-MM-DD`) and is accepted only within a day of the server's date; an endless run sends its seed with its pulls and is saved once the replay shows the run is over.

Email is never returned to the page. Public names are first name plus last initial, or `Signed-in player`. Each room shows its top 10, and a signed-in win shows rank. Signed-out play stays open; a win offers ChatGPT sign-in and survives the return via a temporary shot record. Remove my score removes that player's records in all rooms/versions. Site editors can read the database, including player emails.

The three existing `document.modelContext` tools remain room-aware. A tool-fired shot marks the round assisted; no tool submits a score. No ChatGPT plugin or Apps SDK feature was added.

The local preview uses synthetic sign-in and an ignored SQLite database. Production uses Sites' own sign-in routes and trusted identity headers. No separate backend or external database is needed. `npm run db:generate` maintains the checked Drizzle schema-only migrations. The manifest preserves the same Site ID and prepares Worker/D1 output. Production release checks and the remaining real-sign-in verification are recorded in RELEASE.md.

## Source

- `src/engine.ts`: pure straight-line matching, gravity, finite refills, outcomes, and immutable animation frames.
- `src/rooms.ts` / `src/progress.ts`: seven authored rooms, bumper layouts and rings, and browser progress (stars, daily streak, endless best, wardrobe).
- `src/daily.ts` / `src/daily-table.ts`: seeded daily and endless rooms, and the table of verified daily seeds written by `scripts/find-dailies.mjs` (`scripts/retune-dailies.mjs` re-sets three-star scores without searching again).
- `src/share.ts`: the result card and share text.
- `src/physics.ts` / `src/gameplay.ts`: the plunger lane, deterministic cell-coordinate flight, timed collisions, column landing, and common gameplay scoring.
- `src/main.ts`: mouse/touch plunger pulls, keyboard pulls, cancellation, room picker, cabinet drawing, goals, and ranking UI.
- `src/replay.ts` / `src/server.ts` / `src/database.ts`: replay verification, same-site Worker endpoints, and prepared D1 queries.
- `src/timer.ts` / `src/clock-server.ts`: aiming clock, daily targets, and server timing verification.
- `src/account.ts` / `src/account-ui.ts` / `src/account-server.ts`: account-scoped cloud progress, retry caches, cosmetics, and private replay-verified history.
- `db/schema.ts` / `drizzle/`: same-Site leaderboard, saves, history, and clock schema with append-only migrations.
- `src/effects.ts` / `src/haptics.ts`: layered original effects and independent, best-effort vibration.
- `src/audio.ts`, `src/little-orbit.mp3`, `src/dotling.ts`, and `src/dotfall-plush-atlas.png`: the unchanged soundtrack/audio controls and original DOT-inspired plush cast.

The historical review and video/submission documents remain as the earlier release record. Do not resubmit the Side Quest entry or submit test scores to the live leaderboard.
