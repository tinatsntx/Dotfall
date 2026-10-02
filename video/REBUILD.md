# Video production files

The final MP4s, raw narration WAVs, adjusted narration WAVs, timelines, original gameplay recording, overlays, review frames, captions, thumbnail, and production scripts are included. Nothing needs rendering to finish the Side Quest entry.

For optional edits, the portable Python scripts use their own folder and the bundled DejaVu fonts. Install Python dependencies from requirements.txt and FFmpeg/ffprobe on your OS. requirements.txt records the narration environment versions; use compatible CPU builds for your platform.

```sh
python -m pip install -r requirements.txt
python download-tts-assets.py
python make-narration.py
python render-video.py
python verify-video.py
```

The two third-party TTS model/voice binaries total about 142 MB. Their exact download URLs, sizes, and SHA-256 hashes are in tts-assets.json. They are also retained in the cloud workspace; the main portable ZIP contains the downloader rather than these redistributable third-party weights. The prepared narration WAVs allow rerendering without downloading them.

The original cloud scripts are preserved in source/cloud-originals/. record-gameplay.mjs and the game browser-test scripts refer to the original cloud Playwright/Chromium paths; adapt those paths before optional recording or browser-test reruns on this computer. The included gameplay.webm is already the approved recording.

Linux Python vendor packages, node_modules, caches, Git credentials/metadata, and empty/failed TTS attempts are not included. Those dependencies should be installed for the target OS. No password or API key is included.
