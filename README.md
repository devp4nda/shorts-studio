# Shorts Studio

Local video production pipeline for 9:16 (1080×1920, 30 fps) YouTube Shorts, Facebook Reels, and TikTok videos. Built for global English tech/code explainers and faceless voiceover shorts using your own recorded audio.

**Status:** Tested prototype (local Studio web UI with live `@remotion/player` preview, in-browser voiceover recording/upload, `faster-whisper` word-level transcription, MP4 rendering, and CLI pipeline verified on Windows).

---

## Problem It Solves

Generic template-swapped AI shorts often look repetitive and risk demonetization under platform inauthentic-content rules. Shorts Studio keeps your own voiceover and original explanations at the center, automating the repetitive parts locally:

1. **Studio Web App (`npm run app`):** Create/manage episodes, draft spoken scripts with a teleprompter, record mic audio or upload recordings, fix Whisper word captions, edit timed `ExplainerShort` steps or `FacelessShort` scenes alongside a live 9:16 `@remotion/player` preview, render MP4s, and draft platform social copy.
2. **FFmpeg:** Normalizes voiceover loudness (`-16 LUFS`) and crops landscape clips/B-roll to 9:16 or square.
3. **faster-whisper:** Transcribes speech locally on CPU with word-level timestamps (`captions.json` + `.srt`).
4. **Remotion:** Renders clean, deterministic React/TypeScript compositions with active-word captions positioned inside YouTube Shorts, Facebook Reels, and TikTok UI safe zones.

---

## Tech Stack

- **Web Studio UI & Local API:** React `19`, Vite `8`, Express `5`, Multer, `@remotion/player` `4.0.548`, Lucide icons
- **Video & Motion Graphics:** Remotion `4.0.548`, TypeScript, Zod `4.6.7`, `@remotion/captions`, `@remotion/google-fonts` (`Inter`, `JetBrains Mono`)
- **Media Processing:** FFmpeg & FFprobe (`Gyan.FFmpeg` 9.1)
- **Local Transcription:** Python `3.12` + `faster-whisper` (`base.en`, `int8` CPU inference)
- **Workspace Skills (`.agents/skills/`):** Official `remotion-*` skills plus `shorts-script-and-hooks` and `shorts-content-and-social`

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

## Launching the Web Studio UI

Start both the local Express API (`127.0.0.1:4321`) and Vite frontend (`localhost:5173`):

```powershell
npm run app
```

Or build and serve the static UI from the local Express server (`http://127.0.0.1:4321`):

```powershell
npm run app:build
npm run app:start
```

---

## Daily CLI Workflow (Optional)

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
├── .agents/skills/        # Remotion skills + shorts-script-and-hooks + shorts-content-and-social
├── public/episodes/
│   ├── demo-explainer/    # Synthetic voiceover demo for ExplainerShort
│   └── demo-faceless/     # Demo props for FacelessShort
├── scripts/
│   ├── dev-app.mjs        # Launches Express API + Vite dev server together
│   ├── ffmpeg-utils.mjs   # FFmpeg/FFprobe binary resolution & helpers
│   ├── prep-audio.mjs     # High-pass, loudness normalization, 16kHz WAV export
│   ├── prep-clip.mjs      # Crop/scale video clips to 9:16 or 1:1
│   ├── transcribe.py      # faster-whisper word-level JSON + SRT generator
│   └── build-episode.mjs  # End-to-end episode preparation orchestrator
├── server/
│   ├── index.mjs          # Local Express API + NDJSON job progress streams
│   └── srt.mjs            # Regenerates .srt subtitles when editing captions in UI
├── src/
│   ├── components/        # WordCaptions, ProgressBar, AudioTracks
│   ├── compositions/      # ExplainerShort.tsx, FacelessShort.tsx
│   ├── constants/         # 1080x1920 config & platform safe-zone overlay
│   ├── utils/             # Timing lookup & color helpers
│   ├── fonts.ts           # Inter & JetBrains Mono via @remotion/google-fonts
│   ├── types.ts           # Zod schemas & TypeScript props
│   ├── Root.tsx           # Composition registration & dynamic metadata
│   └── index.ts           # Remotion entry point
├── web/
│   ├── components/        # EpisodeSidebar, VoiceoverTab, VisualsTab, RenderSocialTab, PreviewPane, Dialogs, ToastRegion
│   ├── api.ts             # Typed REST & NDJSON streaming client
│   ├── presets.ts         # Reusable studio theme presets
│   ├── styles.css         # Studio theme, modal, tab, progress, and toast CSS
│   ├── App.tsx            # 3-pane Shorts Studio UI
│   └── main.tsx           # React entry point
├── index.html
├── vite.config.ts
├── tsconfig.web.json
├── remotion.config.ts     # JPEG frame format + yuv420p compatibility settings
├── package.json
└── requirements.txt
```
