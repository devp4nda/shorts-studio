import React, { useEffect, useRef, useState } from 'react';
import { Mic, Music, Square, Upload, Wand2 } from 'lucide-react';
import type { CaptionItem } from '../../src/types';
import { api, type EpisodeBundle } from '../api';

interface VoiceoverTabProps {
  slug: string;
  bundle: EpisodeBundle;
  playheadSec: number;
  isBusyJob: boolean;
  onScriptChange: (script: string) => void;
  onMusicVolumeChange: (volume: number) => void;
  onMusicUploaded: (musicSrc: string, cacheBust: number) => void;
  onAudioUpdated: (meta: EpisodeBundle['meta'], episode: EpisodeBundle['episode'], cacheBust: number) => void;
  onTranscribed: (captions: CaptionItem[], captionsSrt: string) => void;
  onCaptionsChange: (captions: CaptionItem[], captionsSrt: string) => void;
  onSeekToSec: (sec: number) => void;
  onJobLockChange: (busy: boolean) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export const VoiceoverTab: React.FC<VoiceoverTabProps> = ({
  slug,
  bundle,
  playheadSec,
  isBusyJob,
  onScriptChange,
  onMusicVolumeChange,
  onMusicUploaded,
  onAudioUpdated,
  onTranscribed,
  onCaptionsChange,
  onSeekToSec,
  onJobLockChange,
  onNotify,
}) => {
  const [teleprompterOpen, setTeleprompterOpen] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState('');
  const [uploadingAudio, setUploadingAudio] = useState(false);

  const [whisperModel, setWhisperModel] = useState<'base.en' | 'small.en'>('base.en');
  const [trimSilence, setTrimSilence] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [whisperLogs, setWhisperLogs] = useState<string[]>([]);

  const [selectedWordIdx, setSelectedWordIdx] = useState<number | null>(null);
  const [wordDraft, setWordDraft] = useState('');
  const [savingCaptions, setSavingCaptions] = useState(false);

  const meterCanvasRef = useRef<HTMLCanvasElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafMeterRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const wordsInScript = bundle.studio.script.trim()
    ? bundle.studio.script.trim().split(/\s+/).length
    : 0;
  const estSec = Math.round((wordsInScript / 145) * 60);

  useEffect(() => {
    setSelectedWordIdx(null);
    setWordDraft('');
    setWhisperLogs([]);
    setMicError('');
  }, [slug]);

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        const inputs = list.filter((d) => d.kind === 'audioinput');
        setDevices(inputs);
        if (inputs.length > 0 && !selectedDeviceId) {
          setSelectedDeviceId(inputs[0].deviceId);
        }
      })
      .catch(() => {
        // Ignore permission-gated labels before recording starts
      });
  }, [selectedDeviceId]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (rafMeterRef.current) cancelAnimationFrame(rafMeterRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const drawIdleMeter = () => {
    const canvas = meterCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, canvas.height / 2 - 2, canvas.width, 4);
  };

  useEffect(() => {
    drawIdleMeter();
  }, []);

  const startRecording = async () => {
    setMicError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Browser microphone recording is unavailable here. Use Upload Audio instead.');
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : true,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      // Refresh labeled mic devices once permission is granted
      const updatedDevices = await navigator.mediaDevices.enumerateDevices();
      setDevices(updatedDevices.filter((d) => d.kind === 'audioinput'));

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        if (timerRef.current) window.clearInterval(timerRef.current);
        if (rafMeterRef.current) cancelAnimationFrame(rafMeterRef.current);
        stream.getTracks().forEach((t) => t.stop());
        audioCtxRef.current?.close().catch(() => {});
        drawIdleMeter();

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) return;
        setUploadingAudio(true);
        try {
          const result = await api.uploadAudio(slug, blob, 'mic-recording.webm', trimSilence);
          onAudioUpdated(result.meta, result.episode, result.cacheBust);
          onNotify('Recording normalized (-16 LUFS) and saved.', 'success');
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Audio upload failed.';
          setMicError(msg);
          onNotify(msg, 'error');
        } finally {
          setUploadingAudio(false);
        }
      };

      // Live Web Audio meter
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const drawMeter = () => {
        const canvas = meterCanvasRef.current;
        if (!canvas) return;
        const c2d = canvas.getContext('2d');
        if (!c2d) return;
        analyser.getByteTimeDomainData(dataArray);
        c2d.clearRect(0, 0, canvas.width, canvas.height);

        let peak = 0;
        for (let i = 0; i < dataArray.length; i += 1) {
          peak = Math.max(peak, Math.abs(dataArray[i] - 128) / 128);
        }
        const barWidth = Math.max(4, Math.min(canvas.width, peak * canvas.width * 1.4));
        c2d.fillStyle = peak > 0.85 ? '#f59e0b' : '#10b981';
        c2d.fillRect(0, 0, barWidth, canvas.height);
        rafMeterRef.current = requestAnimationFrame(drawMeter);
      };
      drawMeter();

      recorder.start();
      recorderRef.current = recorder;
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 0.1);
      }, 100);
    } catch (err) {
      setMicError(
        err instanceof Error
          ? `Microphone error: ${err.message}`
          : 'Could not access microphone. Check browser permissions or upload a file.'
      );
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    recorderRef.current?.stop();
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setMicError('');
    setUploadingAudio(true);
    try {
      const result = await api.uploadAudio(slug, file, file.name, trimSilence);
      onAudioUpdated(result.meta, result.episode, result.cacheBust);
      onNotify(`Normalized "${file.name}" (${result.meta?.durationSec ?? 0}s).`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process uploaded audio.';
      setMicError(msg);
      onNotify(msg, 'error');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleTranscribe = async () => {
    if (transcribing || isBusyJob) return;
    setTranscribing(true);
    onJobLockChange(true);
    setWhisperLogs([]);

    try {
      const done = await api.transcribe(slug, { model: whisperModel, trimSilence }, (evt) => {
        if (evt.type === 'log') {
          setWhisperLogs((prev) => [...prev.slice(-40), evt.message]);
        }
      });

      if (done.type === 'done' && done.captions) {
        onTranscribed(done.captions, done.captionsSrt || '');
        onNotify(`Transcribed ${done.wordCount ?? done.captions.length} words with Whisper.`, 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Whisper transcription failed.';
      setWhisperLogs((prev) => [...prev, `ERROR: ${msg}`]);
      onNotify(msg, 'error');
    } finally {
      setTranscribing(false);
      onJobLockChange(false);
    }
  };

  const handleSelectWord = (idx: number) => {
    const cap = bundle.captions[idx];
    if (!cap) return;
    setSelectedWordIdx(idx);
    setWordDraft(cap.text.trim());
    onSeekToSec(cap.startMs / 1000);
  };

  const handleApplyAndSaveWord = async () => {
    if (selectedWordIdx === null) return;
    const trimmed = wordDraft.trim();
    if (!trimmed) return;

    const next = bundle.captions.map((c, idx) =>
      idx === selectedWordIdx ? { ...c, text: idx === 0 ? trimmed : ` ${trimmed}` } : c
    );

    setSavingCaptions(true);
    try {
      const res = await api.saveCaptions(slug, next);
      onCaptionsChange(res.captions, res.captionsSrt);
      onNotify('Saved word fix to captions.json and captions.srt.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save captions.', 'error');
    } finally {
      setSavingCaptions(false);
    }
  };

  const handleMusicUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await api.uploadMedia(slug, file, 'music');
      onMusicUploaded(res.src, res.cacheBust || Date.now());
      onNotify(`Background music "${file.name}" ready.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Music upload failed.', 'error');
    }
  };

  const curMs = playheadSec * 1000;
  const musicPct = Math.round((bundle.episode.musicVolume ?? 0.08) * 100);

  return (
    <div className="panel-inner">
      {/* Script & Teleprompter Card */}
      <section className="studio-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Script &amp; Teleprompter</h2>
            <span style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
              {wordsInScript} words · ~{estSec}s spoken pace (target 75–115 words)
            </span>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setTeleprompterOpen((o) => !o)}
          >
            {teleprompterOpen ? 'Compact View' : 'Teleprompter Mode'}
          </button>
        </div>

        <textarea
          className="studio-textarea"
          rows={teleprompterOpen ? 7 : 3}
          style={teleprompterOpen ? { fontSize: 18, lineHeight: 1.55, padding: 14 } : undefined}
          placeholder="Paste or write your spoken English script here to read while recording..."
          value={bundle.studio.script}
          onChange={(e) => onScriptChange(e.target.value)}
        />
      </section>

      {/* Voiceover Recorder & Upload Card */}
      <section className="studio-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Voiceover Input</h2>
            <span style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
              {bundle.episode.audioSrc
                ? `Active: ${bundle.episode.audioSrc} (${bundle.episode.durationSec.toFixed(2)}s)`
                : 'No voiceover recorded or uploaded yet'}
            </span>
          </div>
          <span className="pill font-mono">
            {isRecording ? `REC ${recordSeconds.toFixed(1)}s` : `${bundle.episode.durationSec.toFixed(1)}s`}
          </span>
        </div>

        {devices.length > 0 ? (
          <label className="studio-label">
            <span>Microphone Device</span>
            <select
              className="studio-select"
              value={selectedDeviceId}
              disabled={isRecording}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
            >
              {devices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Microphone ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {!isRecording ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={uploadingAudio}
              onClick={startRecording}
            >
              <Mic size={15} />
              {uploadingAudio ? 'Normalizing...' : 'Record Voiceover'}
            </button>
          ) : (
            <button type="button" className="btn btn-danger" onClick={stopRecording}>
              <Square size={14} />
              Stop &amp; Normalize
            </button>
          )}

          <label className="btn" style={{ cursor: uploadingAudio ? 'not-allowed' : 'pointer' }}>
            <Upload size={14} />
            Upload Audio (.wav / .mp3 / .m4a)
            <input
              type="file"
              accept="audio/*"
              disabled={uploadingAudio || isRecording}
              onChange={handleAudioFileUpload}
              className="sr-only"
            />
          </label>
        </div>

        <canvas
          ref={meterCanvasRef}
          width={420}
          height={14}
          aria-label="Live microphone input level"
          style={{
            width: '100%',
            height: 14,
            borderRadius: 6,
            background: 'var(--studio-bg)',
            border: '1px solid var(--studio-border)',
          }}
        />

        {micError ? (
          <div role="alert" style={{ color: '#fca5a5', fontSize: 12 }}>
            {micError}
          </div>
        ) : null}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 10,
            paddingTop: 6,
            borderTop: '1px solid var(--studio-border-soft)',
          }}
        >
          <label className="studio-label">
            <span>Whisper Model (CPU int8)</span>
            <select
              className="studio-select"
              value={whisperModel}
              disabled={transcribing}
              onChange={(e) => setWhisperModel(e.target.value as 'base.en' | 'small.en')}
            >
              <option value="base.en">base.en (Fast, default)</option>
              <option value="small.en">small.en (Higher accuracy)</option>
            </select>
          </label>

          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer', paddingBottom: 6 }}>
              <input
                type="checkbox"
                checked={trimSilence}
                disabled={transcribing}
                onChange={(e) => setTrimSilence(e.target.checked)}
                style={{ accentColor: 'var(--studio-primary)' }}
              />
              Trim leading silence
            </label>
            <button
              type="button"
              className="btn"
              disabled={transcribing || isBusyJob || !bundle.episode.audioSrc}
              onClick={handleTranscribe}
            >
              <Wand2 size={14} />
              {transcribing ? 'Transcribing...' : 'Transcribe with Whisper'}
            </button>
          </div>
        </div>

        {whisperLogs.length > 0 ? (
          <pre
            className="font-mono"
            style={{
              margin: 0,
              padding: 10,
              borderRadius: 8,
              background: 'var(--studio-bg)',
              border: '1px solid var(--studio-border)',
              fontSize: 12,
              maxHeight: 140,
              overflowY: 'auto',
              color: 'var(--studio-muted)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {whisperLogs.join('\n')}
          </pre>
        ) : null}
      </section>

      {/* Word-Level Caption Editor */}
      <section className="studio-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Word-Level Captions</h2>
            <span style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
              Click a word to jump the preview and fix technical terms
            </span>
          </div>
          <span className="pill font-mono">{bundle.captions.length} words</span>
        </div>

        {bundle.captions.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
            No captions yet. Upload or record audio and run Whisper above.
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {bundle.captions.map((cap, idx) => {
              const isSelected = idx === selectedWordIdx;
              const isCurrent = curMs >= cap.startMs && curMs < cap.endMs;
              return (
                <button
                  key={`${cap.startMs}-${idx}`}
                  type="button"
                  onClick={() => handleSelectWord(idx)}
                  title={`${(cap.startMs / 1000).toFixed(2)}s - ${(cap.endMs / 1000).toFixed(2)}s`}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: `1px solid ${
                      isSelected
                        ? 'var(--studio-primary)'
                        : isCurrent
                        ? 'var(--studio-amber)'
                        : 'var(--studio-border)'
                    }`,
                    background: isSelected ? 'var(--studio-primary)' : 'var(--studio-bg)',
                    color: isSelected ? 'var(--studio-primary-ink)' : 'var(--studio-text)',
                  }}
                >
                  {cap.text.trim()}
                </button>
              );
            })}
          </div>
        )}

        {selectedWordIdx !== null && bundle.captions[selectedWordIdx] ? (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              padding: 10,
              borderRadius: 8,
              background: 'var(--studio-bg)',
              border: '1px solid var(--studio-border)',
            }}
          >
            <span className="font-mono" style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
              {(bundle.captions[selectedWordIdx].startMs / 1000).toFixed(2)}s
            </span>
            <input
              type="text"
              className="studio-input"
              aria-label="Edit selected caption word"
              style={{ flex: 1, minWidth: 140 }}
              value={wordDraft}
              onChange={(e) => setWordDraft(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={savingCaptions}
              onClick={handleApplyAndSaveWord}
            >
              {savingCaptions ? 'Saving...' : 'Save Word Fix'}
            </button>
          </div>
        ) : null}

        {/* Background Music Ducking */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            paddingTop: 10,
            borderTop: '1px solid var(--studio-border-soft)',
          }}
        >
          <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
            <Music size={13} />
            {bundle.episode.musicSrc ? 'Replace Background Music' : 'Add Background Music'}
            <input type="file" accept="audio/*" onChange={handleMusicUpload} className="sr-only" />
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor="bg-music-vol" style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
              Music Vol
            </label>
            <input
              id="bg-music-vol"
              type="range"
              min={0}
              max={30}
              value={musicPct}
              onChange={(e) => onMusicVolumeChange(Number(e.target.value) / 100)}
              style={{ accentColor: 'var(--studio-primary)' }}
            />
            <span className="font-mono" style={{ fontSize: 12, minWidth: 34, textAlign: 'right' }}>
              {musicPct}%
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
