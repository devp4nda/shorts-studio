import argparse
import json
import os
import shutil
import subprocess
import wave
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

import numpy as np  # noqa: E402
from faster_whisper import WhisperModel  # noqa: E402


NO_LEADING_SPACE_CHARS = (".", ",", "!", "?", ";", ":", ")", "]", "}", "'", "’", '"', "%")


def resolve_ffmpeg() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    local_app_data = os.environ.get("LOCALAPPDATA", "")
    if local_app_data:
        link = Path(local_app_data) / "Microsoft" / "WinGet" / "Links" / "ffmpeg.exe"
        if link.exists():
            return str(link)
        packages = Path(local_app_data) / "Microsoft" / "WinGet" / "Packages"
        if packages.exists():
            for pkg in packages.glob("Gyan.FFmpeg*"):
                for exe in pkg.rglob("ffmpeg.exe"):
                    return str(exe)
    raise FileNotFoundError("Could not locate ffmpeg to decode non-16kHz audio.")


def load_audio_16k_mono(input_path: Path) -> np.ndarray:
    """Load 16kHz mono PCM WAV directly or decode any media file via ffmpeg (avoids PyAV v19 API break)."""
    if input_path.suffix.lower() == ".wav":
        with wave.open(str(input_path), "rb") as wf:
            if (
                wf.getnchannels() == 1
                and wf.getsampwidth() == 2
                and wf.getframerate() == 16000
            ):
                pcm = wf.readframes(wf.getnframes())
                return np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0

    ffmpeg = resolve_ffmpeg()
    proc = subprocess.run(
        [
            ffmpeg,
            "-nostdin",
            "-threads",
            "0",
            "-i",
            str(input_path),
            "-f",
            "s16le",
            "-ac",
            "1",
            "-acodec",
            "pcm_s16le",
            "-ar",
            "16000",
            "-",
        ],
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg decode failed: {proc.stderr.decode('utf-8', errors='replace')}")
    return np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float32) / 32768.0


def format_srt_timestamp(ms: int) -> str:
    hours = ms // 3_600_000
    minutes = (ms % 3_600_000) // 60_000
    seconds = (ms % 60_000) // 1000
    millis = ms % 1000
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"


def normalize_token_text(raw_word: str, index: int) -> str:
    stripped = raw_word.strip()
    if not stripped:
        return ""
    if index == 0:
        return stripped
    if stripped.startswith(NO_LEADING_SPACE_CHARS):
        return stripped
    return f" {stripped}"


def build_srt_cues(captions: list[dict], max_words: int = 6, max_chars: int = 42) -> str:
    if not captions:
        return ""

    cues: list[tuple[int, int, str]] = []
    bucket: list[dict] = []
    current_len = 0

    for item in captions:
        token = item["text"]
        token_clean = token.strip()
        if not token_clean:
            continue

        should_flush = bucket and (
            len(bucket) >= max_words
            or (current_len + len(token) > max_chars)
            or (item["startMs"] - bucket[-1]["endMs"] > 700)
        )
        if should_flush:
            text = "".join(w["text"] for w in bucket).strip()
            cues.append((bucket[0]["startMs"], bucket[-1]["endMs"], text))
            bucket = []
            current_len = 0

        bucket.append(item)
        current_len += len(token)

    if bucket:
        text = "".join(w["text"] for w in bucket).strip()
        cues.append((bucket[0]["startMs"], bucket[-1]["endMs"], text))

    lines: list[str] = []
    for idx, (start_ms, end_ms, text) in enumerate(cues, start=1):
        lines.append(
            f"{idx}\n{format_srt_timestamp(start_ms)} --> {format_srt_timestamp(end_ms)}\n{text}\n"
        )
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Transcribe speech to @remotion/captions JSON and optional SRT."
    )
    parser.add_argument("--input", required=True, help="Input WAV/MP3 path")
    parser.add_argument("--out-json", required=True, help="Output captions JSON path")
    parser.add_argument("--out-srt", required=False, help="Optional output SRT path")
    parser.add_argument("--model", default="base.en", help="Whisper model size/name")
    parser.add_argument("--language", default="en", help="Language code")
    parser.add_argument("--device", default="cpu", help="Inference device (cpu or cuda)")
    parser.add_argument("--compute-type", default="int8", help="CTranslate2 compute type")
    args = parser.parse_args()

    input_path = Path(args.input).resolve()
    if not input_path.exists():
        raise FileNotFoundError(f"Audio file not found: {input_path}")

    out_json = Path(args.out_json).resolve()
    out_json.parent.mkdir(parents=True, exist_ok=True)

    print(
        f"[transcribe] Loading faster-whisper model='{args.model}' "
        f"(device={args.device}, compute_type={args.compute_type})"
    )
    model = WhisperModel(args.model, device=args.device, compute_type=args.compute_type)

    audio_array = load_audio_16k_mono(input_path)
    segments, info = model.transcribe(
        audio_array,
        language=args.language,
        vad_filter=True,
        word_timestamps=True,
    )

    captions: list[dict] = []
    last_end_ms = 0

    for segment in segments:
        words = getattr(segment, "words", None) or []
        for word in words:
            text = normalize_token_text(word.word, len(captions))
            if not text:
                continue

            start_ms = max(last_end_ms, round(float(word.start) * 1000))
            end_ms = max(start_ms + 40, round(float(word.end) * 1000))
            timestamp_ms = round((start_ms + end_ms) / 2)
            prob = getattr(word, "probability", None)
            confidence = round(float(prob), 4) if prob is not None else None

            captions.append(
                {
                    "text": text,
                    "startMs": start_ms,
                    "endMs": end_ms,
                    "timestampMs": timestamp_ms,
                    "confidence": confidence,
                }
            )
            last_end_ms = end_ms

    out_json.write_text(json.dumps(captions, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    if args.out_srt:
        out_srt = Path(args.out_srt).resolve()
        out_srt.parent.mkdir(parents=True, exist_ok=True)
        out_srt.write_text(build_srt_cues(captions), encoding="utf-8")

    duration = round(float(getattr(info, "duration", 0.0)), 2)
    print(f"[transcribe] Transcribed {len(captions)} words across {duration}s -> {out_json}")
    if args.out_srt:
        print(f"[transcribe] Wrote SRT -> {Path(args.out_srt).resolve()}")


if __name__ == "__main__":
    main()
