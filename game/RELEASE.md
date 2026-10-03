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
