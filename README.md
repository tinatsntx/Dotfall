# DOTFALL

**October 2 local update:** Five rooms and the requested gameplay/leaderboard changes are built locally, with no push or deployment. The owner reports that the side quest is already submitted; do not resubmit it. Read [the current local handoff](game/LOCAL_HANDOFF.md). The release and submission directions below are historical.


A small browser slingshot/pinball puzzle, programmed with GPT-6.1 Sol (extra-high reasoning) and published to ChatGPT Sites.

- [Play DOTFALL](https://dotfall.tinatsntx.chatgpt.site/)
- [Download the complete project, videos, and handoff](https://github.com/tinatsntx/Dotfall/archive/refs/heads/main.zip)
- [Read the Grok handoff](GROK_HANDOFF.md)
- [Download the 29-second entry video](https://raw.githubusercontent.com/tinatsntx/Dotfall/main/video/Dotfall_Side_Quest_Entry_29s.mp4)
- [Download the longer YouTube-ready video](https://raw.githubusercontent.com/tinatsntx/Dotfall/main/video/Dotfall_Why_I_Built_It_YouTube.mp4)
- [Exact X caption](video/entry-caption.txt)

The game, source/build, art/music, final videos, narration, original recordings, captions, production scripts, test evidence, and Markdown handoff are included. Third-party TTS weights are optional: finished narration is included, and `video/download-tts-assets.py` restores the exact model/voice files with checksum verification if needed.

Nothing has been posted to X or YouTube, or submitted to the Side Quest, by Codex. Grok should read `GROK_HANDOFF.md`, finish the approved X video post and **ChatGPT Sites** entry using the user's Chrome, and record verified outcomes in `submission/RECEIPTS.md`. The YouTube cut is a separate deliverable; YouTube is not an eligible entry platform in the reviewed rules.

The video and caption disclose an entry in OpenAI DevDay Side Quests for a chance to win. One project is to be entered once. The reviewed deadline is October 3, 2026, 4:30 p.m. America/Chicago (CDT).

## Local use

Open `game/artifacts/Dotfall-review.html` in Chrome for the self-contained playable game. For code edits, run `npm ci`, `npm test`, and `npm run dev` from `game/` with Node installed. Read `game/README.md` for details and `video/REBUILD.md` for optional video regeneration.

Run `python tools/verify-package.py` from the extracted repository root to verify all exported file sizes and SHA-256 hashes. Credentials and dependency caches are excluded.
