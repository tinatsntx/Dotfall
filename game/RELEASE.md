# DOTFALL introductory guides and tips release — October 8, 2026

The Room 1 guide restriction and interactive walkthrough are published as **version 10** on the existing public DOTFALL Site. Deployment succeeded at `2026-10-08T13:00:55.279301+00:00` (October 8, 8:00 a.m. America/Chicago).

- Live URL: https://dotfall.tinatsntx.chatgpt.site/
- Site: `appgprj_6abef61731048191bff427aa44a72887`
- Saved version: **10**, `appgprj_6abef61731048191bff427aa44a72887~appgver_533d48e7c1848191933c798205c87202`
- Sites source commit: `4225b254e65d3c86e04012a85a3c39b6ee63129c`
- Deployment: `appgdep_6ac793fe4b7481918b5f90c9eea33c1a`
- Native deployment status: `succeeded`
- Rules version remains `5-timed`
- Archive SHA-256: `b61f0ff4602905bdf5fef7e0f1aefb602c01397d8e280ce4648f1b82e77ab2e7`
- GitHub export: `tinatsntx/Dotfall`, branch `main`, folder `game/`.

## Changes and proof

Only Room 1 shows the numbered destination bands and moving guide marker beside the plunger. Guides stay available on its replays and return when selecting it; all later rooms, Daily and Endless omit them. The prepared local guide change was preserved and audited before publication.

First-time Room 1 play offers three compact interactive tips in the empty upper field: pull/release, four of one color in a straight line, and clear every required color within the shot budget. Score alone does not win. Tips advance after real shots or Next tip, highlight the relevant controls, support Skip/Got it, and can be reopened with How to play. Dismissal is saved locally. Tip controls do not fire a shot, change score/assistance, reset the round, or start the aiming clock. The layout expands for large text; during flight the card keeps its space and becomes inert/hidden. No later-room solutions are revealed.

Version 9 source was opened before editing the Site checkout. Seven protected hosting/schema/migration files stayed byte-identical. Native `npm ci` reported zero vulnerabilities. **All 61 Node tests and eight browser suites passed.** [Onboarding evidence](artifacts/onboarding-browser-report.json) covers Chrome/WebKit at 320px and 375px, manual and shot-driven progression, the original two-shot 80-point Room 1 win, skip/reload/replay, mode exclusions and 200% text without card/board overlap. [Phone screenshot](artifacts/intro-tips-phone.png) shows the walkthrough with the plunger and numbered guide visible. Existing room data, physics, timed ranking, account behavior and database schema are unchanged. Automated browser checks are not physical-phone or human comprehension tests.

## Read-only live checks

[Live evidence](artifacts/intro-live-checks.json) records 200 responses for `/`, `/main.js`, `/api/session` (rules `5-timed`), and `/api/leaderboard?room=drop&version=5-timed`. An isolated phone-size browser verified the initial Room 1 tips/guide, absence in every later room/Daily/Endless, and restoration on return to Room 1. It fired no shots and made no application writes. Cloudflare browser-challenge POSTs are counted separately from application requests. Synthetic unlocks existed only in that isolated browser's local storage.

No test score or account write was submitted to production. The Side Quest was not resubmitted.

---

# DOTFALL first-touch audio release — October 5, 2026

The audio startup fix is published as **version 9** on the existing public DOTFALL Site. Deployment succeeded at `2026-10-05T22:28:59.817296+00:00` (October 5, 5:28 p.m. America/Chicago).

- Live URL: https://dotfall.tinatsntx.chatgpt.site/
- Site: `appgprj_6abef61731048191bff427aa44a72887`
- Saved version: **9**, `appgprj_6abef61731048191bff427aa44a72887~appgver_cda08ef8ff448191853456b2a2006717`
- Sites source commit: `62f1a0db813835f9e501332ea1498a88086ff434`
- Deployment: `appgdep_6ac424a2f0748191bdfeb7fcbc342a19`
- Native deployment status: `succeeded`
- Rules version remains `5-timed`
- Archive SHA-256: `54e5ca9164f0bf82017ebeff5be30a823518fd6a9674efb24bf79d1e1a27327b`
- GitHub export: `tinatsntx/Dotfall`, branch `main`, folder `game/`.

## Changes and proof

The owner reported silence on iPhone despite a Pause label; pausing/restarting enabled sound. Audio now retries resume/play in trusted touch release, click and key gestures, primes the existing shared context, and requests playback-category routing where supported. The header/equalizer require advancing media and context clocks before claiming playback. A rejected, stalled or unresolved startup offers one-tap Enable sound recovery. This detects stalled browser playback; it cannot measure a physical speaker or system mute.

WebKit testing also exposed a compatibility click labeled as a mouse event after a touch pointerup, which toggled music twice. That duplicate is now suppressed; a new real mouse press clears suppression, and keyboard/assistive clicks remain usable. Requested music/effects mute choices persist through retries, and the existing context/source are reused.

Version 8's source was opened before editing. All seven protected hosting/schema/migration files stayed byte-identical. Native `npm ci` reported zero vulnerabilities; **61 Node tests and all seven browser suites passed**. The new [audio-startup report](artifacts/audio-startup-report.json) covers first-touch playback, denied media, press-down suspension recovering on release, frozen context clocks, unresolved resume promises, single-tap recovery, mute preferences and one context/source. Chrome exercises Web Audio; the Windows WebKit binary lacks Web Audio and exercises HTML music fallback plus actual touch event ordering. **No physical iPhone speaker test is claimed.** Existing rules, timers, ranking and database schema are unchanged.

## Read-only live checks

All five checks in [audio-startup-live-checks.json](artifacts/audio-startup-live-checks.json) passed after deployment:

| Request | Result |
| --- | --- |
| `GET /` | **200**, game and music element present. |
| `GET /audio.js` | **200**, progress checks and playback routing present. |
| `GET /main.js` | **200**, touch-release retries, Enable sound and click deduplication present. |
| `GET /api/session` | **200**, rules version `5-timed`. |
| `GET /api/leaderboard?room=drop&version=5-timed` | **200**, valid top/personal/total response. |

No live test score or account write was submitted. The Side Quest was not resubmitted. The owner's physical iPhone retest remains the acceptance step for the reported device.

---

# DOTFALL sound and haptics release — October 5, 2026

Richer gameplay effects and independent haptics are published as **version 8** on the existing public DOTFALL Site. Deployment succeeded at `2026-10-05T21:54:38.745299+00:00` (October 5, 4:54 p.m. America/Chicago).

- Live URL: https://dotfall.tinatsntx.chatgpt.site/
- Site: `appgprj_6abef61731048191bff427aa44a72887`
- Saved version: **8**, `appgprj_6abef61731048191bff427aa44a72887~appgver_27d2f6525dec819188262017bc12008e`
- Sites source commit: `ffafe7c5ef0dff367aa026f0bd2fa62cfc24c676`
- Deployment: `appgdep_6ac41c96f8d481918d969b229e8b07b0`
- Native deployment status: `succeeded`
- Rules version remains `5-timed`
- Archive SHA-256: `dd98b794a519fa31cf958ea8974215d2bb305acde232239004d369931e57706f`
- GitHub export: `tinatsntx/Dotfall`, branch `main`, folder `game/`, including this sound/haptics implementation and release evidence.

## Changes and local proof

Fifteen original cues combine short noise/transient layers, pitch sweeps, and tuned resonances. Plunger pulls tick and launches twang; bumpers have metallic impacts, rails clack, dots pop on landing, rings/cascades chime, and results have dedicated cues. Music ducks during important effects. Music and effects have separate levels and mute controls. Scheduled voices have finite tails, disconnect on completion, and cancel on restart or hidden-page suspension. The soundtrack asset is unchanged.

Haptics have an independent persisted toggle and brief pull detents, launch/impact/landing taps, cascade/ring patterns, and result patterns. They work with effects and music muted. Reduced motion defaults haptics off, with an explicit override. Missing, denied, or throwing vibration APIs show unavailable while gameplay continues. [Current browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate#browser_compatibility) excludes iPhone Safari; compatible Android browsers can provide vibration. API success does not prove physical hardware feedback.

The current Site source was opened/restored from version 7 before editing. Its hosting manifest and all schema/migration files were preserved byte for byte. No D1 changes or gameplay/ranking rules changes were made. `npm ci` in the release checkout reported zero vulnerabilities, and **all 61 Node tests passed** before saving/deployment. All **six local browser checks passed** without page errors, including original touch/desktop gameplay, phone layouts, 320px and 200%-text, music controls/recovery, seven rooms/daily/endless, account progress/history, and the new sound/haptic checks. Source was pushed to the same Site repository before its matching archive was saved/deployed; public access was retained.

The new browser check rendered every cue, verified finite non-silent output without clipping, captured actual touch-phone game audio with music off, tested independent mute/volume, cancellation, vibration preferences/failures, and collision-triggered bumper sounds. The captured effects-only output had RMS about 0.0283 and peak about 0.300. Review artifacts: [effects-browser-report.json](artifacts/effects-browser-report.json), [arcade-effects-preview.wav](artifacts/arcade-effects-preview.wav), and [arcade-effects-live.webm](artifacts/arcade-effects-live.webm). These are automated Chrome/emulated-phone tests; no human listening rating or physical-device haptic measurement is claimed.

## Read-only live checks

Completed at `2026-10-05T21:55:17.236Z`; full results in [sound-haptics-live-checks.json](artifacts/sound-haptics-live-checks.json).

| Request | Result |
| --- | --- |
| `GET /` | **200**, includes Haptics, Effects volume, and Music volume controls. |
| `GET /effects.js` | **200**, layered cue synthesis present. |
| `GET /haptics.js` | **200**, independent saved vibration preference and feedback present. |
| `GET /audio.js` | **200**, independent effects level and cancellation present. |
| `GET /main.js` | **200**, event/impact sound and haptic hooks present. |
| `GET /api/session` | **200**, signed-out state and unchanged `5-timed` rules. |
| `GET /api/leaderboard?room=drop&version=5-timed` | **200**, valid public leaderboard response. |

No test score was submitted to the live leaderboard. No Side Quest entry was submitted or resubmitted. Real production sign-in/account writes and physical phone feedback remain human acceptance checks.

---

# DOTFALL timer and member perks release — October 5, 2026

The owner-approved timer and account perks are published as **version 7** on the existing public Site. Deployment succeeded at `2026-10-05T21:34:10.644012+00:00` (October 5, 4:34 p.m. America/Chicago).

- Live URL: https://dotfall.tinatsntx.chatgpt.site/
- Site: `appgprj_6abef61731048191bff427aa44a72887`
- GitHub source: `tinatsntx/Dotfall`, branch `main`, folder `game/`, including this timer/perks implementation.
- Saved version: **7**, `appgprj_6abef61731048191bff427aa44a72887~appgver_28359f910e508191bfb643be0180d37b`
- Sites source commit: `d10848e267bd3b90173de61347ef06dc7374127c`
- Deployment: `appgdep_6ac417cab2288191901a80bb61ee7039`
- Native deployment status: `succeeded`
- Rules version: `5-timed`
- Archive SHA-256: `ce8969ca9198afe89271d68584d7853b82c5ff656139e9014b1f5ed1c6b34bbb`

## What changed

All modes remain open to guests. The aiming clock starts on the first pull and pauses during flight and cascades. Rooms 1–2 allow 120 seconds, Rooms 3–4 allow 100, Rooms 5–7 allow 80, and Daily allows ten seconds per authored par shot, shared by everyone on that date. Endless stays untimed. Overtime players can finish and unlock rooms, but earn at most two stars and cannot rank. The result panel shows elapsed and target. Server clock records must match the replayed shots for timed leaderboard eligibility; unavailable or expired timing records cannot rank.

Signed-in players get cloud stars/unlocks/bests/streaks/wardrobe, their latest 50 private verified results, a Starlight halo, and a Midnight cabinet. Account caches are isolated from guest progress and other accounts; importing guest progress is explicit. Save failures retain progress for retry. Cosmetics do not change gameplay. Personal progress imports/saves never establish leaderboard eligibility. Assisted rounds remain unranked and never submit scores.

## Preparation and tests

The current Site source was restored first from `82ed36d673a11a6efa3c86cf5e0f0401fd7108d4`. Its same-Site hosting manifest and original `0000_dapper_vulture.sql` migration remain unchanged. The append-only `0001_nappy_scarlet_spider.sql` migration creates `player_saves`, `player_history`, and `play_clocks`; it does not alter or delete existing scores. Rules `5-timed` use a separate score partition; older score rows remain stored.

A clean `npm ci` in the restored release checkout reported zero vulnerabilities. `npm test` passed **all 61 tests**, zero failures/skips, before version saving/deployment. All five local browser checks passed with no page errors: desktop/touch plunger flows, small screens and 200% text, music, seven rooms/daily/endless, sign-in return, member cosmetic gates, progress/history/wardrobe restored in another browser, overtime completion without ranking, sign-out isolation, and cloud-save retry. These auth/browser tests use local synthetic headers and SQLite. The exact Site source was pushed before the archive was saved and deployed. The existing public audience was preserved.

## Read-only production checks

Checked at `2026-10-05T21:34:45.016Z`; machine-readable results are in [artifacts/timed-live-checks.json](artifacts/timed-live-checks.json).

| Request | Result |
| --- | --- |
| `GET /` | **200**, game HTML includes the timer and account/history UI. |
| `GET /api/session` | **200**, signed-out response reports **`5-timed`** and exposes no email. |
| `GET /api/leaderboard?room=drop&version=5-timed` | **200**, valid public top-list response. |
| `GET /api/profile` without authentication | **401**, sign-in required. |
| `GET /timer.js` | **200**, deployed room targets and daily par allowance present. |
| `GET /account-ui.js` | **200**, account-scoped cloud/cache client present. |
| `GET /style.css` | **200**, member cabinet styling present. |

Native database overview confirms binding `DB` and tables `room_scores`, `player_saves`, `player_history`, and `play_clocks` on this same Site. No separate backend or Site was created. Site editors can read stored emails, saves, and history; the game discloses this.

Real ChatGPT sign-in, cross-device cloud saves, and signed-in result writes still need a human production acceptance playthrough. Local synthetic-auth checks do not prove the production sign-in return flow. No test score was submitted to the live leaderboard. No Side Quest entry was submitted or resubmitted.

---

# DOTFALL arcade release — October 5, 2026

The requested GitHub build is published to the existing public DOTFALL Site. The deployment succeeded at `2026-10-05T20:12:14.745422+00:00` (October 5, 3:12 p.m. America/Chicago).

- Live URL: https://dotfall.tinatsntx.chatgpt.site/
- Site: `appgprj_6abef61731048191bff427aa44a72887`
- GitHub source: `tinatsntx/Dotfall`, branch `main`, commit `ac30e6570c5397245cef2e9e67412b49ea519478`, folder `game/`.
- Saved version: **6**, `appgprj_6abef61731048191bff427aa44a72887~appgver_5dcf88a8aee081919c6a82aa742e6fc2`
- Sites source commit: `82ed36d673a11a6efa3c86cf5e0f0401fd7108d4`
- Deployment: `appgdep_6ac40495f3bc8191b267f636f14480f0`
- Native deployment status: `succeeded`
- Rules version: `4-arcade`
- Archive SHA-256: `13392b7acf5db4a3e50bcc735c554d5aea5a46983fd785f63db40cd373f15d37`

## Preparation and tests

The Site's current source was restored first, at commit `3ab93f3f0ad776d215af67db73f82f257e866409`. Its `src/`, `tests/`, `scripts/`, `README.md`, and `LOCAL_HANDOFF.md` were replaced with exact files from the specified GitHub commit. No obsolete files remained in those directories. `.openai/hosting.json`, `db/`, and `drizzle/` were preserved byte for byte, with no schema generation or changes. The existing package/lockfile and TypeScript settings already matched the requested commit and were retained.

`npm ci` succeeded and reported zero vulnerabilities. `npm test` built the client and Worker and passed **all 51 tests**, with zero failures, skips, or cancellations, before source publication, version saving, or deployment. The archive was packaged from the exact source state pushed to the existing Sites repository. No new Site was created; the existing public audience was retained.

## Live checks

Read-only production checks completed at `2026-10-05T20:12:35.669Z`:

| Request | Result |
| --- | --- |
| `GET /` | **200**, `text/html`; contains the DOTFALL game and client script. |
| `GET /api/session` | **200**, `application/json`; `rulesVersion` is **`4-arcade`**, `signedIn` is `false`. |
| `GET /api/leaderboard?room=drop&version=4-arcade` | **200**, `application/json`; valid top-list response, total `0`. |

No test scores were submitted to the live leaderboard. No Side Quest entry was submitted or resubmitted. This release verification covers the requested tests and public endpoints; it does not claim a signed-in production score lifecycle or a new browser/device acceptance run.

---

# DOTFALL release — October 2, 2026

The owner authorized publication with “ship it,” superseding the earlier local-only instruction. All seven requested changes are published to the existing public DOTFALL Site. No new Site, separate backend, ChatGPT plugin, modifier system, or Side Quest submission was created.

- Live URL: https://dotfall.tinatsntx.chatgpt.site/
- Site: `appgprj_6abef61731048191bff427aa44a72887`
- Saved version: 5, `appgprj_6abef61731048191bff427aa44a72887~appgver_a675106861fc8191a5c85e2816885f3c`
- Sites source commit: `3ab93f3f0ad776d215af67db73f82f257e866409`
- Deployment: `appgdep_6ac062a438c081919a9c7189fe7c3614`
- Native deployment status: `succeeded` at `2026-10-03T02:04:29.104688+00:00` (October 2, 9:04 p.m. America/Chicago).
- Archive SHA-256: `320663a773f5c490db681b406f834d2023083b5184079e328d4266cdae1fa39f`
- Implementation commit in the GitHub export: `978c9717f7c89f6072ed342931e1b2154bcac269`. This release record is added by a subsequent documentation commit; Sites and GitHub have separate source histories.

## Verified

The release checkout was restored from the same Site's current source. Its source, tests, migrations, and hosting manifest were updated from the tested GitHub export. All 35 Node tests passed again there, including the original 17 engine/physics fixtures. The archive was packaged from the exact source state pushed to the Sites repository, saved, and deployed through the native Sites tools. Dependency installation reported zero vulnerabilities. The earlier complete local browser suite remains recorded in [LOCAL_HANDOFF.md](LOCAL_HANDOFF.md).

Native Sites database inspection confirms the same Site has D1 binding `DB` and table `room_scores`. Read-only production checks confirm:

- `/` returns 200 and contains the room picker, mobile goal strip, and leaderboard UI.
- `/main.js` and `/little-orbit.mp3` return 200 with the expected JavaScript/audio types.
- `/api/session` returns signed-out state and rules version `2-bumper-start`, without exposing an email.
- `/api/leaderboard?room=drop&version=2-bumper-start` returns 200 and an empty top 10/personal rank response. This verifies the live Worker can query its migrated D1 table.
- A public request supplying fabricated identity headers still returns `signedIn: false`; the platform strips untrusted identity headers.

## Remaining verification

Real ChatGPT sign-in, a signed-in human win submission, personal rank, and removal still need a production playthrough. They pass through the local synthetic-auth/SQL adapter, but that is not proof of the production sign-in return flow. No test score or assisted round was submitted to the live leaderboard. Native modelContext invocation was not exercised; its three existing tools and assisted-round handling pass the local adapter checks.

The owner reports that the Side Quest is already submitted. Do not resubmit it.
