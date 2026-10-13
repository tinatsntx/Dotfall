# Visible leaderboard and recorded round activity

Review change prepared October 13, 2026. **Not merged or published.**

## Scope and ownership

The work began from clean GitHub main `beb1876d5844921b8c9055d3e3c3e77ad40b4588` in an isolated clone, on `feat/visible-leaderboard-activity`. The original checkout was read only. The supported Sites source helper opened the existing Site in a separate directory at `4225b254e65d3c86e04012a85a3c39b6ee63129c`; its game sources and existing migrations matched GitHub. No AGENTS.md or additional `.agents` instructions were present in the selected source.

Existing identity: `appgprj_6abef61731048191bff427aa44a72887`, public URL https://dotfall.tinatsntx.chatgpt.site/, live version 10. Hosting manifest, DB binding, authentication, access policy, existing migrations and scoring rules were preserved. No Site was created; no source was pushed to Sites, version saved, live migration run or production deployment attempted. GitHub review publishing is separate from Site production.

## Result

- A prominent Leaderboard button sits beside Score. Current-room top three and recorded starts/completions sit immediately below the board, before instructions, progress and Wardrobe.
- Full scores use a native modal dialog with a sticky Back to game control, keyboard focus containment, Escape, restored trigger focus, scrolling and narrow-screen layout. Score controls wait for ready/end rather than interrupting flight or cascades.
- Aiming time deliberately continues while scores are open or the page is scrolled. The sheet shows the time and an explicit notice. No new clock pause action was introduced; giving unlimited browse pauses would add free aiming time. Players can browse freely before their first pull or after the round. Endless remains untimed.
- New aggregate activity begins with this update. One launched first shot starts a round; a server-replayed terminal win or loss completes it. Guest, signed-in, assisted and overtime play count. Profiles, page views, canceled pulls and retries do not create extra rounds. Existing scores are not backfilled as activity.
- Counts are per current room/rules version, labeled as recorded rounds, never people or online users. Unavailable data remains unavailable rather than becoming zero. Empty boards invite a first score or shot.

## Data and retry behavior

`round_activity` stores aggregate starts/completions and the first recorded date per room/rules version. `round_receipts` stores only a hashed random per-round capability, room/rules, first power, endless seed (or -1), completion flag and expiry. No account/email/IP/user-agent/fingerprint is added to activity. Completion shot records are checked but not stored by activity.

The seven-day capability timestamp is inseparable from its hashed identity, so a delayed retry cannot extend its own expiry or be counted again after receipt cleanup. Expired receipts are deleted on the next accepted start; aggregate totals remain. The UI and README disclose this lazy deletion. The client keeps up to 20 pending round events under independent localStorage keys, preserves a newer completion during an in-flight start acknowledgement, and retries on load, reconnect and every 30 seconds. Offline/blocked requests, disabled storage or expired/capped queues may be missing. This is client-reported mechanical activity, not human verification or a bot-prevention system.

D1 batches atomically insert/transition a receipt and increment the matching aggregate using SQLite `changes()`. Strict shapes, bounded JSON, same-origin writes, valid modes/rules and replay validation guard the public endpoint. Score/profile/delete authorization is unchanged and remains separate.

## Independent review

A separate reviewer inspected the diff and ran the unit checks. Initial review identified two P2 issues: a shared browser retry queue could lose another tab's pending round, and retention wording promised earlier physical deletion than implemented. Both were fixed, with two dedicated cross-tab regression tests. Independent re-review found **no remaining source-code blockers** and passed all 29 targeted activity/account/timer/leaderboard tests. The reviewer also flagged that new ignored build outputs must be included in this repository's checked-in distribution; the review package includes those modules and migration artifacts.

## Verification

- TypeScript compilation and Worker/static/standalone builds pass.
- All **72** Node rules, physics, gameplay, modes, accounts, clocks, leaderboard and activity tests pass.
- New browser checks cover 320/375/1280px layouts, top-three rendering, dialog focus/Escape, active timer continuity, blocked hidden launches, guest starts/wins, reload/sign-in deduplication, Daily/Endless labels, and honest unavailable states.
- Existing onboarding checks pass in Chrome and WebKit at 320/375px, including 200% text and unchanged two-shot Room 1 wins.
- All **nine browser scripts pass** after the fixes: gameplay smoke, standalone/review, music toggle, rooms, account, effects/haptics, audio startup, onboarding, and community. The final rerun of the remaining six completed without page errors. See the committed `artifacts/*report.json` files and `community-*` screenshots.
- A full browser run found a four-color mobile stat wrap pushing the tray below the viewport. The stat/goal spacing was corrected; final suite results are recorded with the committed browser reports.
- The existing room browser test assumed every day's clean Daily route earned exactly two stars. Today's fixture earns three; the assertion now checks reward availability against the earned total, while the rules tests still verify the star thresholds. Score-removal tests now open the visible dialog, and score-loading waits accept its current loading copy.
- Activity tests use local SQLite through the production Worker. All browser data is confined to the loopback preview; no test scores or activity were submitted to production.
- Screenshots named `community-*` show synthetic Example names for populated leaderboards. They do not represent production scores or player counts.

Physical iPhone/Android hardware remains untested. Browser automation uses desktop Chrome with mobile viewports/touch and WebKit. Production migration/runtime verification awaits approval and deployment. Sites deployment URLs are production, so no hosted preview Site was created.

## Approval handoff

Review the draft PR and local `artifacts/Dotfall-review.html` or screenshots. The standalone artifact supports gameplay; cloud features require the local Worker preview (`npm ci`, `npm test`, `npm run dev`) and its synthetic local sign-in.

After approval, merge through the normal repository flow, open the same existing Site source through the current Sites helper, port the reviewed game source/schema/migrations/tests/build inputs, run the Sites build/package workflow, and deploy to the same Site with its unchanged public audience. Do not replay these local test records into production. The new schema-only migration is `0002_flippant_trauma.sql`; no data backfill is needed. Reconfirm the current live/source head before that later release.
