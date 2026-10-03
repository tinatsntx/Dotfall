# DOTFALL local handoff — October 2, 2026

**Publication addendum:** The owner subsequently said “ship it.” Version 5 is now published to the same public Site; [RELEASE.md](RELEASE.md) records the deployment and live D1 checks. The sections below preserve the original local implementation handoff and its verification boundary before that authorization. The no-resubmission instruction still applies.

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
