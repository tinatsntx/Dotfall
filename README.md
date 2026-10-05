# DOTFALL

**October 5 release:** Seven rooms, Daily, Endless, aiming timers, richer gameplay sounds, independent haptics, and signed-in cloud progress/history/cosmetics are live on the existing DOTFALL Site as version 9. First-touch audio now retries on release, confirms advancing playback before showing Pause, and offers one-tap recovery for a blocked start; WebKit duplicate touch clicks are suppressed. Everyone can play; only signed-in, unassisted runs that meet the timed rules can rank. [Release proof and remaining physical-device verification](game/RELEASE.md) records the exact source, deployment, and live checks. The owner reports the Side Quest is already submitted; do not resubmit it. Earlier submission documents are historical.


A small browser slingshot/pinball puzzle, programmed with GPT-6.1 Sol (extra-high reasoning) and published to ChatGPT Sites.

- [Play DOTFALL](https://dotfall.tinatsntx.chatgpt.site/)
- [Download the complete project, videos, and handoff](https://github.com/tinatsntx/Dotfall/archive/refs/heads/main.zip)
- [Read the Grok handoff](GROK_HANDOFF.md)
- [Download the 29-second entry video](https://raw.githubusercontent.com/tinatsntx/Dotfall/main/video/Dotfall_Side_Quest_Entry_29s.mp4)
- [Download the longer YouTube-ready video](https://raw.githubusercontent.com/tinatsntx/Dotfall/main/video/Dotfall_Why_I_Built_It_YouTube.mp4)
- [Exact X caption](video/entry-caption.txt)

The game, source/build, art/music, final videos, narration, original recordings, captions, production scripts, test evidence, and Markdown handoff are included. Third-party TTS weights are optional: finished narration is included, and `video/download-tts-assets.py` restores the exact model/voice files with checksum verification if needed.

The owner reports that the Side Quest is already submitted. Codex did not submit or resubmit it. `GROK_HANDOFF.md` and `submission/RECEIPTS.md` preserve the earlier handoff; their entry instructions are superseded by the owner's no-resubmission instruction. The YouTube cut remains a separate deliverable.

The video and caption disclose an entry in OpenAI DevDay Side Quests for a chance to win. One project is to be entered once. The reviewed deadline is October 3, 2026, 4:30 p.m. America/Chicago (CDT).

## Local use

Open `game/artifacts/Dotfall-review.html` in Chrome for the self-contained playable game. For code edits, run `npm ci`, `npm test`, and `npm run dev` from `game/` with Node installed. Read `game/README.md` for details and `video/REBUILD.md` for optional video regeneration.

Run `python tools/verify-package.py` from the extracted repository root to verify all exported file sizes and SHA-256 hashes. Credentials and dependency caches are excluded.
