# DOTFALL Room 1 teaching and guide limits — October 8, 2026

The owner asked to keep numbered destination guides only beside the Room 1 plunger, then chose interactive tips for the first few moves. This combines the existing local Room 1 guide restriction with a three-step walkthrough. Initial tips teach dragging the dot down and releasing, matching four of one color in any straight direction, and collecting every required color before shots run out. The win explanation explicitly says score alone does not win.

The compact card occupies the empty upper field in Room 1. Tips advance after real shots, allow manual Next, and support Skip/Got it plus How to play. Dismissal is saved locally; previously cleared Room 1 defaults to replay-only. Tip controls never fire, change score/assistance, reset the round, or start the clock. The first clock still starts on the first pull. Highlighting points to the plunger, board and goals. Guides/tips are absent from later rooms, Daily and Endless. The plunger, physics, room data, rules, account logic and schema are unchanged.

The new onboarding browser check exercises Chrome and WebKit at 320px/375px, actual touch button handling, automatic/manual progression, the original two-shot 80-point Room 1 win, skip/reload/replay, later-mode exclusion, and 200% text without card/board overlap. The upper field expands for large text. Current deployment evidence is in RELEASE.md. No physical-device usability study is claimed.

---

# DOTFALL first-touch audio fix — October 5, 2026

The owner reported silence on iPhone until pausing and restarting music. This update retries audio resume/play in trusted release/click/key gestures, primes the existing context, and uses playback-session routing where the browser supports it. The header and equalizer require advancing audio clocks before claiming playback; blocked or stalled requests offer one-tap recovery. Music/effects mute preferences stay independent. WebKit touch compatibility clicks are deduplicated even when labeled as mouse events, preventing a single tap from immediately toggling music back off.

The existing context/source are reused, and gameplay/ranking rules and database schema stay unchanged. Regression fixtures cover denied media, a suspended press-down, a frozen clock, an unresolved resume promise, one-tap recovery, and deliberate music mute. The Windows WebKit binary has no Web Audio support: its tests cover HTML music fallback and real touch event ordering; context/effects fixtures use Chrome. Physical iPhone speaker output remains unverified. Current deployment evidence is in RELEASE.md.

---

# DOTFALL sound and haptics update — October 5, 2026

This follow-up implements richer gameplay sounds and independent vibration requested by the owner. It is published as version 8 on the same public DOTFALL Site. Earlier releases below remain historical; current publication proof is in RELEASE.md.

- Fifteen original sound cues use tuned resonances, transient/noise layers, and pitch sweeps: spring detents, eased pull, launch, land, bumper, rail, ring, cascade, unlock, refill, winning clear, win, loss, miss, and overtime. No external sound service, downloads, or new dependencies are required. Bumper and rail sounds follow the same actual collision clock as visuals.
- Music and effects have separate levels and toggles, with effects at 70% by default. Impacts/cascades duck music briefly. Muting effects or setting their level to zero silences them; finite voices disconnect, and restart or a hidden page cancels pending/tailing cues. The existing music track is unchanged.
- Haptics have their own persisted on/off choice. Brief pull detents, launch/impact/land taps, cascade/ring patterns, and result patterns run independently of sound. Reduced motion defaults vibration off, with an explicit override. The UI handles a missing API, denied request, or exception as unavailable and keeps gameplay running. Browser acceptance does not prove physical vibration hardware. Current iPhone Safari cannot provide web vibration ([MDN compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate#browser_compatibility)); compatible Android browsers can. An API returning true is not a guarantee that hardware actually vibrated.
- Rules remain `5-timed`; timing, room fixtures, auth, assisted handling, leaderboard, cloud data, schema, and migrations are unchanged.

Verification: all 61 Node tests and six browser checks pass. The new effects check renders every cue and verifies finite, non-silent, unclipped output, captures real game audio with music off, checks volume/mute independence, cancellation, and haptic call/fallback behavior in phone emulation. Existing touch/desktop, 320px, 200%-text, soundtrack, room/mode, and account checks pass. Review artifacts include arcade-effects-preview.wav, arcade-effects-live.webm, and effects-browser-report.json. No human audition, real-device vibration measurement, or production authenticated score write is claimed. No live test scores or Side Quest resubmission.

---

# DOTFALL timer and member perks — October 5, 2026

This update implements the owner-approved account perks and aiming-time targets. It is published as version 7 on the existing public DOTFALL Site; see RELEASE.md for exact IDs and read-only live checks. Earlier handoffs below are historical.

- Guests can play all seven Rooms, Daily, and Endless, view public top tens, and earn existing cosmetics. Sign-in offers cloud progress, personal results, a Starlight halo, and a Midnight cabinet; these cosmetics do not change scoring.
- Rooms 1–2 allow 120 seconds of aiming, Rooms 3–4 allow 100, and Rooms 5–7 allow 80. Daily targets are ten seconds per authored par shot, shared by everyone playing that date. Endless remains untimed.
- The aiming clock starts with the first pull or keyboard launch, continues between shots, and pauses during flights/cascades. Expiry does not end play. A win over target still unlocks the next room but earns at most two stars and does not rank. The win panel reports elapsed and target.
- The server records round timing, accepts one replayable shot per pause, validates sequence, and bounds animation exclusions. Ranking requires a matching completed server clock within target and replay verification. A missing/expired/unavailable clock saves a verified personal result without ranking it. No client-supplied elapsed time or score can establish eligibility. Anonymous clocks use random round capabilities that can be claimed once after sign-in. They expire after an hour; completed wins awaiting sign-in after that remain personal results. This validates recorded timing and gameplay, not whether a human supplied inputs; existing tool-fired rounds stay assisted and never submit scores.
- Cloud data is keyed by the trusted player header, with separate account caches and guest storage. Save merges keep maximum stars/bests/daily progress, derive streaks from daily wins, and preserve unsynced changes for retry. Guest progress is imported only through an explicit button. This personal convenience data is not leaderboard evidence.
- Server-verified results enter private history, including overtime results; the UI displays the most recent 50. Exact submission retries are idempotent. Assisted play remains personal browser/cloud progress and does not produce ranked results or verified result-history entries.
- New append-only migration `0001_nappy_scarlet_spider.sql` creates `player_saves`, `player_history`, and `play_clocks`. The deployed `0000` migration and leaderboard table are unchanged. Production never creates schema at runtime.
- Rules version is `5-timed`, giving the new timing eligibility its own leaderboards. Earlier scores and earned progress are preserved. Email never appears in API responses; account caches use an opaque hash. The UI discloses that Site editors can read emails, saves, and history.

## Verification

All 61 Node tests pass: existing rules/physics/daily/endless checks plus cloud authentication, player isolation, concurrent merge, idempotent history, clock sequence/claim checks, target calculation, pause/resume, and overtime exclusion. All five browser checks pass with no page errors, covering the original desktop/touch/music/320px/200%-text checks, seven room/daily/endless wins, guest sign-in return, member cosmetics, a second browser restoring the cloud wardrobe/progress/history, account sign-out isolation, overtime completion/capped stars/unranked history, and cloud retry.

Browser account tests use the loopback synthetic identity and local SQLite only. Real ChatGPT sign-in and signed-in production writes still require a human acceptance playthrough. No test scores are to be submitted to the live Site. Do not resubmit the Side Quest.

---

# DOTFALL replay update — October 5, 2026 (second pass)

This section adds to the plunger redesign below and supersedes its room table, rules version, and test counts. Nothing was pushed, published, or deployed, and the live site was not opened or changed.

## What was added

1. **Daily room.** `dailyRoom(date)` builds one room per calendar date from a table of 90 seeds (`src/daily-table.ts`); the table repeats after 90 days. Boards start from four proven shapes that the seed recolors, mirrors, and tops up, with a fresh queue and refills. `scripts/find-dailies.mjs` keeps only seeds with a clean win (no bumper, no ring, column bands at least four percent wide) of four to ten shots, and records a second verified route for the three-star score. The date is the player's local date; the server accepts a daily record within one day of its own date. Each daily has its own leaderboard id. A streak counts consecutive local days with a win.
2. **Endless mode.** A random seed per run fixes the board, the queue, and the refills. There are no goals; the run ends when any stack reaches the top, or after 300 shots. The record carries the seed and the server replays it; the score is saved only if the replay shows the run is over. The leaderboard's last column is shots survived.
3. **Skill-shot ring.** Every room except the first has a lit ring that steps to a new place after each shot. A dot whose center passes within 0.1 cell of the ring's center earns 25 points, paid before it lands. The ring's pulls are marked in pink on the plunger gauge. Rings are placed clear of every bumper layout.
4. **Two rooms.** The Locked Room has three locked dots, which unlock on their first match and clear on their second. The Shifting Room alternates between a corner bumper and a mid-field bumper, one layout per shot, and the gauge follows.
5. **Rewards.** Lifetime stars (best per room plus best per daily) unlock three hats and two cabinet colors. Only earned rewards are ever applied, whatever storage says.
6. **Share card.** A three-star win, any daily win, and any endless run offer a card (canvas PNG) and text. The card and text appear at once; the device share sheet is tried next, then the clipboard.
7. **Feel.** Cast leans toward the dot and hops on clears; bumpers kick and nudge the cabinet; the winning clear holds for 0.9 seconds with its own chord; phones vibrate on release, bumper, ring, and clears. Reduced motion removes the movement; the Effects toggle removes sound and vibration.

The rules version is `4-arcade`. The engine gained locked pieces (lowercase letters) and a seeded stream for endless rooms; its original tests are unchanged and pass.

| Room | Goals | Shots | Bumpers | Idea | Two-star shots left | Three-star score |
| --- | --- | ---: | ---: | --- | ---: | ---: |
| The Drop Room | Pip 4, Bloop 4 | 10 | 0 | | 6 | 80 |
| The Bank Room | Pip 5, Bloop 5, Sprig 5 | 12 | 1 | ring | 4 | 500 |
| The Rebound Room | All four, 6 each | 16 | 2 | | 6 | 580 |
| The Tight Room | All four, 6 each | 14 | 1 | | 4 | 700 |
| The Pinball Room | All four, 6 each | 14 | 3 | mid-field bumper | 4 | 560 |
| The Locked Room | All four, 6 each | 16 | 1 | locked dots | 3 | 800 |
| The Shifting Room | All four, 6 each | 14 | 1, moving | moving bumper | 3 | 1100 |

## Verification and limits

- All 51 Node tests pass, including a replay of every daily seed's clean route and three-star route, endless replay acceptance and rejection, locked-dot rules, ring payment against the gauge, streak arithmetic, and reward thresholds.
- All four browser checks pass against the local preview, including seven room wins, a daily win with streak and share text, a hat and cabinet color that persist, and an endless run whose score matches a replay of its seed.
- Not verified on a real device: phone vibration and the native share sheet. Headless Chrome has no vibration, and the share sheet was only exercised through its clipboard and on-page fallbacks.
- Sound was checked for errors, not judged by ear. The hats are simple drawn shapes over the existing plush art.
- Endless runs are short. In simulation, random pulls last about 13 shots and a one-shot-lookahead player about 21 (range 16 to 39), scoring about 545.
- Daily three-star scores sit 40% of the way from the verified clean win to the best verified route, so some need most of the 14 shots and several rings.
- The sibling copy in `Dotfall/game` was not updated.

---

# DOTFALL plunger redesign — October 5, 2026

This section supersedes the launcher, physics, trace, and room details in the October 2 handoff below. Everything else there (leaderboard, privacy, sign-in, storage, deployment limits) still holds. Nothing was pushed, published, or deployed, and the live site was not opened or changed.

## What changed

1. The top-left sling is replaced by a pinball plunger. A lane runs up the right side and over an arch; the dot leaves the arch moving left and falls. A shot is one number, the pull in whole percents (`{power}`), so the rules version is `3-plunger` and earlier leaderboard rows are no longer shown.
2. The plunger is the only launcher. The player pulls the dot, the spring, or the knob below the cabinet and lets go; the plunger follows the pointer one to one after a quarter-cell deadzone, across three cells of travel. The power slider, the angle slider, and the Launch button are removed. Keyboard users pull with Down/Up (five percent) and Right/Left (one percent), let go with Enter or Space, and ease the pull with Escape. A tool launch winds the plunger back briefly before it fires.
3. Trajectory trace lines are removed. The cabinet shows the percent of the current or last pull, a mark on the lane gauge holds the last pull, and the message line reports the power, rebounds, and landing column.
4. A dot lands in the column it is over. A taller neighboring stack is a wall, so a dot that meets its side drops into the gap beside it, and the flight animation ends in the cell where the dot rests. Shots can no longer leave the field; a rally against the bumpers always ends because bumpers soften after the fourth hit.
5. Bumpers sit where only the hardest pulls reach them. The Pinball Room adds one mid-field. Small dots under each column show the next leftover piece waiting to join it.
6. The Drop Room and The Tight Room have new boards, so rooms 3, 4, and 5 no longer share a winning route. The Rebound Room keeps its board, queue, leftovers, goals, and budget.
7. A gauge beside the plunger marks how far to pull for each column on the current board, and marks the pulls that reach the bumpers as a gold ✦ zone. It is drawn from the same physics as the shot (`pullBands`) and is recomputed when the stacks change. It is the only aiming aid: it names a column, not a cell, and shows nothing for bumper landings.
8. The Tight Room has 14 shots instead of 12. In rooms 4 and 5 the three-star score is set so that a clean win plus one bumper cascade reaches it; a clean win alone earns two stars.
9. The win panel covers the whole cabinet, the focus ring no longer appears after a mouse pull, and the layout tightens on short laptop screens so the full pull fits.

| Room | Goals | Shots | Bumpers | Two-star shots left | Three-star score |
| --- | --- | ---: | ---: | ---: | ---: |
| The Drop Room | Pip 4, Bloop 4 | 10 | 0 | 6 | 80 |
| The Bank Room | Pip 5, Bloop 5, Sprig 5 | 12 | 1 | 4 | 500 |
| The Rebound Room | All four, 6 each | 16 | 2 | 6 | 580 |
| The Tight Room | All four, 6 each | 14 | 1 | 4 | 700 |
| The Pinball Room | All four, 6 each | 14 | 3 | 4 | 560 |

Each room has a bumper-free winning route and a three-star route in `tests/room-routes.json`, both replayed by the unit tests.

## Verification and limits

- All 40 Node tests pass. The engine tests are unchanged. The physics, gameplay, and room tests were rewritten for the plunger; the original eight-column Rebound route still reaches 580 through real power input.
- All four browser checks pass against the local preview: desktop mouse pulls, phone touch pulls, keyboard pulls, five room wins, sign-in return, rank and removal, tool-assisted exclusion, bumper flash timing, and network recovery. Reports contain no browser page errors.
- Across the five starting boards, a one-percent change in pull moves a clean shot to another column about 8% of the time, and a bumper shot about half the time. Bumper shots are exact and repeatable at a given percent, but they are not forgiving.
- A simulated player who knows the right column and pulls with about ±3% error wins rooms 1, 2, 3 and 5 in roughly 100%, 93%, 78% and 63% of games; at ±6% that falls to 90%, 40%, 50% and 10%. These are low estimates from a weak planner. In The Tight Room the same kind of player only won on the nine-shot line even with 14 shots, so recovery after a wrong landing there is still hard.
- The sibling copy in `Dotfall/game` was not updated.

---

# DOTFALL local handoff — October 2, 2026

The seven requested changes are implemented locally on `codex/five-rooms-local`, starting from GitHub commit `f1bb594`. No source was pushed, no Sites operation was run, and the live site was not fetched, opened, or changed. The owner reports that the side quest is already submitted. Do not resubmit it. The two Claude writeups were design references; the owner's request controls the scope.

## What changed

1. Five authored rooms, selected by a row of buttons. Wins unlock the next room. Browser storage keeps stars and best scores. Each room contains its identity/name, board, queue, finite leftovers, color goals, budget, bumpers, and star thresholds. Room 3 copies the original board, queue, leftovers, goals, budget, and two bumpers exactly. Rails and sling coordinates are unchanged across rooms. Original win/loss precedence and cascade/refill behavior remain.
2. Physics records each collision's time and target. Bumper sound and a flash on that specific bumper follow the flight animation's clock. Rails and the ceiling cannot trigger a bumper flash. Restart and room changes cancel stale flight, effects, and resolution work.
3. Phone goals appear beside Score, Cascade, and Shots, with icons, remaining counts, and completion marks. The full goal panel remains. Launch fits the tested phone viewports.
4. Only the completed previous trajectory is drawn, faintly, until the next launch. Changing aim cannot change the trace. There is no landing preview.
5. Every real bumper-hit shot starts its clearing cascade at ×2, then ×3, and so on. Human controls, tools, and server replay use `fireShot` in `src/gameplay.ts`. Rail-only shots start at ×1. The rules version is `2-bumper-start`. The lower-level rules API retains its original default so the original literal fixtures remain valid; this is not a player-selectable modifier.
6. Miss feedback suggests a gentler pull or different angle. It names the side when the final position is beyond a rail. A simulation timeout uses the generic message. Full-stack contact still spends a shot.
7. Same-site Worker leaderboard, using the logical Sites D1 binding `DB`. Only a replay-verified win can be written. The server recomputes physics, bumper bonuses, cascades, outcome, score, and shots left from bounded angle/power records. A client-supplied score, player identity, column, bonus, assisted round, old version, unfinished round, or shots after a win is rejected.

| Room | Goals | Shots | Bumpers | Two-star shots left | Three-star score |
| --- | --- | ---: | ---: | ---: | ---: |
| The Drop Room | Pip 4, Bloop 4 | 10 | 0 | 6 | 80 |
| The Bank Room | Pip 5, Bloop 5, Sprig 5 | 12 | 1 | 4 | 500 |
| The Rebound Room | All four, 6 each | 16 | 2 | 6 | 580 |
| The Tight Room | All four, 6 each | 12 | 2 | 3 | 600 |
| The Pinball Room | All four, 6 each | 14 | 3 | 4 | 650 |

One star is a win; two stars require the stated remaining shots; three stars require the target score. A three-star score takes precedence. Stars and best scores only improve. The Drop Room can be won with two straight-down, minimum-power shots. Each room has a checked real-aim route in `tests/room-routes.json`; the final room also has an explicit three-star bank-shot test.

## Leaderboard and privacy

The table has one best row per authenticated email, room, and rules version. A higher score replaces the best; equal scores replace it only with more shots left. Ranking orders score, shots left, first achievement, then insertion order for achievements in the same millisecond. Identical retry submissions do not move the achievement timestamp. No wins counter or account/profile system was added.

Identity comes only from Sites' server-side `oai-authenticated-user-email` header. Email is the private key, as requested, even though the current platform documentation also describes a stable user ID. Responses do not include emails or shot records. The optional full-name header becomes first name plus last initial; percent-encoded UTF-8 is decoded only with the corresponding encoding header. Missing or unsuitable names become `Signed-in player`, never an email or free-text nickname.

Anyone can play or read the current room's top 10. A signed-in win shows the verified personal best and rank on the win panel. A signed-out win keeps a temporary, email-free shot record in browser storage and offers a top-level `/signin-with-chatgpt?return_to=%2F` link. On return, the record is submitted and removed only after success. Failed submissions retain the record and expose retry. The removal button deletes all room/version scores for the header's player and clears the pending record; other players' rows remain. The UI states: “Site editors can read the database, including player emails.”

The three existing `document.modelContext` tools remain. Read reports the current room, budget, goals, rules version, and assisted status. Restart restarts the current room. Any successful tool-fired shot marks the whole round assisted, including a round finished using human controls. Its panel says “Played with ChatGPT — not ranked.” No tool submits a score. The assisted flag is an honesty marker, not proof against a modified browser or scripted play. Deterministic replay verifies the recorded run, not who supplied its inputs.

## Run and verify locally

Use Node 24 or newer for the local SQLite adapter. From `game/`:

```sh
npm ci
npm test
npm run dev
# With that local preview still running, in a second terminal:
npm run test:browser
```

The preview listens only at `http://127.0.0.1:4173/`. Its sign-in route is a local synthetic account (`Preview Player`) and its database is ignored `.local/preview.sqlite`. It strips incoming identity headers before injecting the synthetic identity. This adapter is outside the production Worker and is never bundled. It creates no external database or separate deployed backend. Set `DOTFALL_BROWSER` to a Chromium executable if needed; on Windows the browser tests use installed Chrome when available.

`npm run db:generate` generates Drizzle migrations. The checked schema-only migration and journal are in `drizzle/`. Production runtime code never creates or alters tables.

`npm run build` produces `dist/client/`, the self-contained `artifacts/Dotfall-review.html`, bundled `dist/server/index.js`, and `dist/.openai/` manifest/migrations. The existing asset and soundtrack files are unchanged. `.openai/hosting.json` retains the existing Site ID `appgprj_6abef61731048191bff427aa44a72887`, switches from static-only hosting to Worker output, sets `d1` to `DB`, and leaves `r2` null. No new Site, plugin, connector, Apps SDK integration, or modifier system was added.

## Verification and limits

- All 35 Node tests pass, including the original 17 engine/physics tests with their source unchanged. The original eight-shot route retains the exact 580-point rule fixture. Real bumper-free angle/power inputs retain that result in the original browser checks.
- All five rooms have real-aim wins. The ×2 bumper bonus and rail exclusion are checked separately, and the bundled Worker replays the same five records as the game.
- SQL checks run the generated migration and actual prepared application queries against local SQLite through a D1-shaped adapter. They cover identity, strict replay rejection, best replacement, tie order, top 10 and personal rank, version/room isolation, header-scoped removal, bounded payloads, and failure responses. These are local SQL/Worker checks, not a claim of live D1 acceptance.
- Original desktop/touch browser smoke, 320px standalone/200% text/audio recovery checks, and desktop/touch music-toggle checks pass. The new room browser check covers progression, mobile goals, trace behavior, measured impact timing, cancellation, sign-in return, rank/removal, tool-assisted exclusion, and network/submission recovery. Reports contain no browser page errors.
- Browser authentication tests use only the local synthetic account, and WebMCP uses an injected test adapter. Native ChatGPT authentication, native WebMCP, deployed Worker asset routing, and live D1 binding/migration behavior were not tested or changed. Those require a later authorized deployment to this same Site.
- The installed Sites package-preparation validator accepts this output as a Worker build. Dependency audit reports zero vulnerabilities. No cloud CI or deployment run was initiated.

The screenshots and reports in `artifacts/` document the local build. Historical deployment/submission documents elsewhere in the repository describe the earlier release; they do not authorize publishing or another entry.
