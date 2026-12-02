# Shorts Studio

Local video production pipeline for 9:16 (1080×1920, 30 fps) YouTube Shorts, Facebook Reels, and TikTok videos. Built for global English tech/code explainers and faceless voiceover shorts using your own recorded audio.

**Status:** Tested prototype (audio prep, local `faster-whisper` word-level transcription, Remotion Studio preview, and MP4 rendering verified end-to-end on Windows).

---

## Problem It Solves

Generic template-swapped AI shorts often look repetitive and risk demonetization under platform inauthentic-content rules. Shorts Studio keeps your own voiceover and original explanations at the center, automating the repetitive parts locally:

1. **FFmpeg** normalizes your voiceover loudness (`-16 LUFS`) and converts screen recordings or B-roll to 9:16.
2. **faster-whisper** transcribes speech locally on CPU with word-level timestamps (`captions.json` + `.srt`).
3. **Remotion** renders clean, deterministic React/TypeScript compositions with active-word captions positioned inside YouTube Shorts, Facebook Reels, and TikTok UI safe zones.

---

## Tech Stack

- **Video & Motion Graphics:** Remotion `4.0.548`, React `19`, TypeScript, Zod `4.6.7`, `@remotion/captions`, `@remotion/google-fonts` (`Inter`, `JetBrains Mono`)
- **Media Processing:** FFmpeg & FFprobe (`Gyan.FFmpeg` 9.1)
- **Local Transcription:** Python `3.12` + `faster-whisper` (`base.en`, `int8` CPU inference)

---

## Prerequisites

- **Node.js** (v20+ recommended) and **npm**
- **Python 3.12**
- **FFmpeg & FFprobe** on `PATH` (or installed via `winget install --id Gyan.FFmpeg --exact`)

---

## Setup (Fresh Machine)

```powershell
# 1. Install Node dependencies
npm install

# 2. Create Python virtual environment and install faster-whisper
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
```

---

## Daily Episode Workflow

### 1. Prepare audio and generate word-level captions

Record your English voiceover (`.wav`, `.mp3`, or `.m4a`) and run:

```powershell
npm run prepare-episode -- --slug my-first-tip --audio "C:\path\to\recording.wav" --template explainer --title "Stop Writing Nested Ifs"
```

Optional flags:
- `--template explainer|faceless` (defaults to `explainer`)
- `--model base.en` (or `small.en` for higher accuracy)
- `--trim-silence` (trims leading silence before loudness normalization)

This generates files in `public/episodes/my-first-tip/`:
- `voiceover.mp3` — normalized voiceover audio
- `voiceover-16k.wav` — 16kHz mono PCM audio for Whisper (gitignored)
- `captions.json` — word-level timestamps for Remotion
- `captions.srt` — standard SRT subtitles for native platform uploads
- `meta.json` — duration and asset paths
- `episode.json` — editable props for your template steps/scenes

*(Optional)* If you have landscape B-roll or a screen recording to crop into 9:16 or square format:

```powershell
npm run prep-clip -- --input "C:\path\to\clip.mp4" --output "public\episodes\my-first-tip\clip.mp4" --mode vertical
```

### 2. Edit props and preview in Remotion Studio

Open `public/episodes/my-first-tip/episode.json` to customize your steps, code snippets, bullet points, or scenes, then preview live:

```powershell
npm run dev
```

Set `"showSafeZones": true` temporarily in `episode.json` if you want to inspect the YouTube Shorts / Reels / TikTok safe-zone guides (`top: 180px`, `bottom: 380px`, `left: 64px`, `right: 140px`).

### 3. Render final 1080×1920 MP4

```powershell
# For ExplainerShort:
npm run render -- ExplainerShort out/my-first-tip.mp4 --props=public/episodes/my-first-tip/episode.json

# Or for FacelessShort:
npm run render -- FacelessShort out/my-first-tip.mp4 --props=public/episodes/my-first-tip/episode.json
```

---

## Project Layout

```text
shorts-studio/
├── public/episodes/
│   ├── demo-explainer/    # Synthetic voiceover demo for ExplainerShort
│   └── demo-faceless/     # Demo props for FacelessShort
├── scripts/
│   ├── ffmpeg-utils.mjs   # FFmpeg/FFprobe binary resolution & helpers
│   ├── prep-audio.mjs     # High-pass, loudness normalization, 16kHz WAV export
│   ├── prep-clip.mjs      # Crop/scale video clips to 9:16 or 1:1
│   ├── transcribe.py      # faster-whisper word-level JSON + SRT generator
│   └── build-episode.mjs  # End-to-end episode preparation orchestrator
├── src/
│   ├── components/        # WordCaptions, ProgressBar, AudioTracks
│   ├── compositions/      # ExplainerShort.tsx, FacelessShort.tsx
│   ├── constants/         # 1080x1920 config & platform safe-zone overlay
│   ├── utils/             # Timing lookup & color helpers
│   ├── fonts.ts           # Inter & JetBrains Mono via @remotion/google-fonts
│   ├── types.ts           # Zod schemas & TypeScript props
│   ├── Root.tsx           # Composition registration & dynamic metadata
│   └── index.ts           # Remotion entry point
├── remotion.config.ts     # JPEG frame format + yuv420p compatibility settings
├── package.json
└── requirements.txt
```
