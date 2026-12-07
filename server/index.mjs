import express from 'express';
import multer from 'multer';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { probeMedia, resolveBinary, runCommand } from '../scripts/ffmpeg-utils.mjs';
import { captionsToSrt } from './srt.mjs';

const ROOT_DIR = process.cwd();
const EPISODES_DIR = path.resolve(ROOT_DIR, 'public', 'episodes');
const OUT_DIR = path.resolve(ROOT_DIR, 'out');
const DIST_WEB_DIR = path.resolve(ROOT_DIR, 'dist-web');
const UPLOAD_TEMP_DIR = path.join(os.tmpdir(), 'shorts-studio-uploads');

fs.mkdirSync(EPISODES_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_TEMP_DIR, { recursive: true });

const SLUG_RE = /^[a-z0-9][a-z0-9-_]{0,63}$/i;

let activeJob = null;

function assertValidSlug(slug) {
  if (!slug || !SLUG_RE.test(slug)) {
    const err = new Error('Invalid episode slug. Use letters, numbers, hyphens, or underscores.');
    err.statusCode = 400;
    throw err;
  }
  return slug;
}

function getEpisodeDir(slug) {
  return path.join(EPISODES_DIR, assertValidSlug(slug));
}

function readJsonIfExists(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function inferTemplate(episode, studio) {
  if (studio?.template === 'faceless' || studio?.template === 'explainer') {
    return studio.template;
  }
  if (episode && Array.isArray(episode.scenes)) {
    return 'faceless';
  }
  return 'explainer';
}

function defaultStudioData(template = 'explainer') {
  return {
    template,
    themePreset: template === 'faceless' ? 'warm-amber' : 'emerald-studio',
    script: '',
    social: {
      youtubeTitle: '',
      youtubeDescription: '',
      facebookCaption: '',
      tiktokCaption: '',
      linkedinPost: '',
    },
  };
}

function buildStarterEpisode({ slug, template, title }) {
  const cleanTitle = title || slug.replace(/[-_]+/g, ' ');
  if (template === 'faceless') {
    return {
      title: cleanTitle,
      hook: 'One clear idea in under 45 seconds',
      audioSrc: '',
      captionsSrc: `episodes/${slug}/captions.json`,
      durationSec: 9,
      accentColor: '#F59E0B',
      musicVolume: 0.08,
      showSafeZones: false,
      scenes: [
        {
          id: 'scene-1',
          startSec: 0,
          endSec: 3,
          mediaType: 'card',
          label: 'THE HOOK',
          headline: cleanTitle,
          subtext: 'Record your voiceover in Tab 1 or upload a clip.',
          kenBurns: 'zoom-in',
          bgGradient: ['#0F172A', '#1E293B'],
        },
        {
          id: 'scene-2',
          startSec: 3,
          endSec: 6,
          mediaType: 'card',
          label: 'THE SHIFT',
          headline: 'Show the contrast or key mechanism',
          subtext: 'Upload images or 9:16 B-roll clips in Visuals & Sync.',
          kenBurns: 'pan-right',
          bgGradient: ['#111827', '#0F3B3E'],
        },
        {
          id: 'scene-3',
          startSec: 6,
          endSec: 9,
          mediaType: 'card',
          label: 'TAKEAWAY',
          headline: 'End with one practical takeaway',
          subtext: 'Sync scene transitions directly to your playhead.',
          kenBurns: 'zoom-out',
          bgGradient: ['#18181B', '#27272A'],
        },
      ],
    };
  }

  return {
    category: 'TECH TIP',
    title: cleanTitle,
    hook: 'Quick breakdown in under 45 seconds',
    audioSrc: '',
    captionsSrc: `episodes/${slug}/captions.json`,
    durationSec: 9,
    accentColor: '#10B981',
    musicVolume: 0.08,
    showSafeZones: false,
    steps: [
      {
        id: 'step-1',
        badge: '01 / PROBLEM',
        title: 'Spot the common pattern',
        startSec: 0,
        endSec: 3,
        codeLanguage: 'ts',
        highlightLines: [1],
        code: '// Before: verbose branching\nconst mode = input === "fast" ? 1 : 0;',
      },
      {
        id: 'step-2',
        badge: '02 / REFACTOR',
        title: 'Make intent obvious',
        startSec: 3,
        endSec: 6,
        codeLanguage: 'ts',
        highlightLines: [2],
        code: 'const MODE_MAP = { fast: 1, safe: 0 } as const;\nconst mode = MODE_MAP[input] ?? 0;',
      },
      {
        id: 'step-3',
        badge: '03 / TAKEAWAY',
        title: 'Why this works better',
        startSec: 6,
        endSec: 9,
        bullets: [
          'Easier to scan in code review',
          'Simple to extend with new entries',
          'Predictable fallback handling',
        ],
      },
    ],
  };
}

function summarizeEpisode(slug) {
  const dir = getEpisodeDir(slug);
  const episodePath = path.join(dir, 'episode.json');
  const episode = readJsonIfExists(episodePath);
  if (!episode) return null;

  const studio = readJsonIfExists(path.join(dir, 'studio.json'));
  const captions = readJsonIfExists(path.join(dir, 'captions.json'), []);
  const meta = readJsonIfExists(path.join(dir, 'meta.json'));
  const template = inferTemplate(episode, studio);
  const mp4Path = path.join(OUT_DIR, `${slug}.mp4`);
  const hasRenderedMp4 = fs.existsSync(mp4Path);
  const mp4Stat = hasRenderedMp4 ? fs.statSync(mp4Path) : null;
  const epStat = fs.statSync(episodePath);

  return {
    slug,
    template,
    title: episode.title || slug,
    durationSec: Number(episode.durationSec || meta?.durationSec || 0),
    hasAudio: Boolean(episode.audioSrc && fs.existsSync(path.join(ROOT_DIR, 'public', episode.audioSrc))),
    wordCount: Array.isArray(captions) ? captions.length : 0,
    hasRenderedMp4,
    mp4SizeBytes: mp4Stat ? mp4Stat.size : 0,
    updatedAt: epStat.mtime.toISOString(),
  };
}

function resolvePythonBin() {
  const winVenv = path.resolve(ROOT_DIR, '.venv', 'Scripts', 'python.exe');
  if (fs.existsSync(winVenv)) return winVenv;
  const unixVenv = path.resolve(ROOT_DIR, '.venv', 'bin', 'python');
  if (fs.existsSync(unixVenv)) return unixVenv;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function findRawUpload(episodeDir) {
  const entries = fs.readdirSync(episodeDir);
  const match = entries.find((name) => name.startsWith('raw-upload.'));
  return match ? path.join(episodeDir, match) : null;
}

function sanitizeAssetFilename(originalName) {
  const ext = path.extname(originalName).toLowerCase();
  const base = path
    .basename(originalName, ext)
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'asset';
  return `${base}-${Date.now()}${ext}`;
}

function initNdjson(res) {
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
}

function writeNdjson(res, payload) {
  if (!res.writableEnded) {
    res.write(`${JSON.stringify(payload)}\n`);
  }
}

function rewriteEpisodePrefix(obj, oldSlug, newSlug) {
  const oldPrefix = `episodes/${oldSlug}/`;
  const newPrefix = `episodes/${newSlug}/`;
  if (typeof obj === 'string') {
    return obj.startsWith(oldPrefix) ? `${newPrefix}${obj.slice(oldPrefix.length)}` : obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => rewriteEpisodePrefix(item, oldSlug, newSlug));
  }
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = rewriteEpisodePrefix(v, oldSlug, newSlug);
    }
    return out;
  }
  return obj;
}

const audioUpload = multer({
  dest: UPLOAD_TEMP_DIR,
  limits: { fileSize: 100 * 1024 * 1024 },
});

const mediaUpload = multer({
  dest: UPLOAD_TEMP_DIR,
  limits: { fileSize: 250 * 1024 * 1024 },
});

const app = express();
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, activeJob });
});

app.get('/api/episodes', (_req, res) => {
  const entries = fs.readdirSync(EPISODES_DIR, { withFileTypes: true });
  const list = entries
    .filter((d) => d.isDirectory() && SLUG_RE.test(d.name))
    .map((d) => summarizeEpisode(d.name))
    .filter(Boolean)
    .sort((a, b) => a.slug.localeCompare(b.slug));
  res.json({ episodes: list });
});

app.get('/api/episodes/:slug', (req, res, next) => {
  try {
    const slug = assertValidSlug(req.params.slug);
    const dir = getEpisodeDir(slug);
    const episode = readJsonIfExists(path.join(dir, 'episode.json'));
    if (!episode) {
      return res.status(404).json({ error: `Episode "${slug}" not found.` });
    }

    const existingStudio = readJsonIfExists(path.join(dir, 'studio.json'));
    const template = inferTemplate(episode, existingStudio);
    const studio = {
      ...defaultStudioData(template),
      ...(existingStudio || {}),
      template,
      social: {
        ...defaultStudioData(template).social,
        ...(existingStudio?.social || {}),
      },
    };

    const captions = readJsonIfExists(path.join(dir, 'captions.json'), []);
    const srtPath = path.join(dir, 'captions.srt');
    const captionsSrt = fs.existsSync(srtPath)
      ? fs.readFileSync(srtPath, 'utf8')
      : captionsToSrt(captions);
    const meta = readJsonIfExists(path.join(dir, 'meta.json'));

    const mp4Path = path.join(OUT_DIR, `${slug}.mp4`);
    const renderOutput = fs.existsSync(mp4Path)
      ? {
          url: `/outputs/${slug}.mp4`,
          localPath: `out/${slug}.mp4`,
          sizeBytes: fs.statSync(mp4Path).size,
        }
      : null;

    res.json({
      slug,
      template,
      episode,
      captions,
      captionsSrt,
      meta,
      studio,
      renderOutput,
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/episodes', (req, res, next) => {
  try {
    const rawSlug = String(req.body?.slug || '').trim().toLowerCase();
    const slug = assertValidSlug(rawSlug);
    const title = String(req.body?.title || '').trim() || slug;
    const duplicateFromSlug = req.body?.duplicateFromSlug
      ? assertValidSlug(String(req.body.duplicateFromSlug).trim())
      : null;

    const dir = getEpisodeDir(slug);
    if (fs.existsSync(dir)) {
      return res.status(409).json({ error: `Episode "${slug}" already exists.` });
    }

    if (duplicateFromSlug) {
      const sourceDir = getEpisodeDir(duplicateFromSlug);
      if (!fs.existsSync(sourceDir)) {
        return res.status(404).json({ error: `Source episode "${duplicateFromSlug}" not found.` });
      }
      fs.cpSync(sourceDir, dir, { recursive: true });
      const epPath = path.join(dir, 'episode.json');
      const sourceEpisode = readJsonIfExists(epPath);
      if (sourceEpisode) {
        const updatedEpisode = rewriteEpisodePrefix(sourceEpisode, duplicateFromSlug, slug);
        updatedEpisode.title = title;
        writeJson(epPath, updatedEpisode);
      }
      const metaPath = path.join(dir, 'meta.json');
      const sourceMeta = readJsonIfExists(metaPath);
      if (sourceMeta) {
        const updatedMeta = rewriteEpisodePrefix(sourceMeta, duplicateFromSlug, slug);
        updatedMeta.slug = slug;
        writeJson(metaPath, updatedMeta);
      }
      const studioPath = path.join(dir, 'studio.json');
      const sourceStudio = readJsonIfExists(studioPath);
      const template = inferTemplate(sourceEpisode, sourceStudio);
      writeJson(studioPath, {
        ...defaultStudioData(template),
        ...(sourceStudio || {}),
        template,
      });
    } else {
      const template = req.body?.template === 'faceless' ? 'faceless' : 'explainer';
      fs.mkdirSync(dir, { recursive: true });
      writeJson(path.join(dir, 'episode.json'), buildStarterEpisode({ slug, template, title }));
      writeJson(path.join(dir, 'studio.json'), defaultStudioData(template));
      writeJson(path.join(dir, 'captions.json'), []);
      fs.writeFileSync(path.join(dir, 'captions.srt'), '', 'utf8');
    }

    res.status(201).json({ summary: summarizeEpisode(slug) });
  } catch (err) {
    next(err);
  }
});

app.put('/api/episodes/:slug', (req, res, next) => {
  try {
    const slug = assertValidSlug(req.params.slug);
    const dir = getEpisodeDir(slug);
    if (!fs.existsSync(dir)) {
      return res.status(404).json({ error: `Episode "${slug}" not found.` });
    }

    if (req.body?.episode) {
      writeJson(path.join(dir, 'episode.json'), req.body.episode);
    }
    if (req.body?.studio) {
      writeJson(path.join(dir, 'studio.json'), req.body.studio);
    }

    res.json({ ok: true, summary: summarizeEpisode(slug) });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/episodes/:slug', (req, res, next) => {
  try {
    const slug = assertValidSlug(req.params.slug);
    if (activeJob?.slug === slug) {
      return res.status(409).json({
        error: `Cannot delete "${slug}" while a ${activeJob.type} job is running for it.`,
      });
    }

    const dir = getEpisodeDir(slug);
    if (!fs.existsSync(dir)) {
      return res.status(404).json({ error: `Episode "${slug}" not found.` });
    }

    fs.rmSync(dir, { recursive: true, force: true });
    const mp4Path = path.join(OUT_DIR, `${slug}.mp4`);
    if (fs.existsSync(mp4Path)) {
      fs.rmSync(mp4Path, { force: true });
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

app.put('/api/episodes/:slug/captions', (req, res, next) => {
  try {
    const slug = assertValidSlug(req.params.slug);
    const dir = getEpisodeDir(slug);
    if (!fs.existsSync(dir)) {
      return res.status(404).json({ error: `Episode "${slug}" not found.` });
    }

    const rawCaptions = req.body?.captions;
    if (!Array.isArray(rawCaptions)) {
      return res.status(400).json({ error: 'Expected a "captions" array.' });
    }

    const normalized = rawCaptions.map((item, idx) => {
      const text = String(item?.text ?? '');
      const startMs = Math.max(0, Math.round(Number(item?.startMs ?? 0)));
      const endMs = Math.max(startMs + 40, Math.round(Number(item?.endMs ?? startMs + 40)));
      return {
        text: idx === 0 ? text.trimStart() : text,
        startMs,
        endMs,
        timestampMs:
          item?.timestampMs !== undefined && item?.timestampMs !== null
            ? Math.round(Number(item.timestampMs))
            : Math.round((startMs + endMs) / 2),
        confidence:
          item?.confidence !== undefined && item?.confidence !== null
            ? Number(item.confidence)
            : null,
      };
    });

    writeJson(path.join(dir, 'captions.json'), normalized);
    const srt = captionsToSrt(normalized);
    fs.writeFileSync(path.join(dir, 'captions.srt'), srt, 'utf8');

    res.json({ ok: true, captions: normalized, captionsSrt: srt });
  } catch (err) {
    next(err);
  }
});

app.post('/api/episodes/:slug/audio', audioUpload.single('file'), async (req, res, next) => {
  const tempPath = req.file?.path;
  try {
    const slug = assertValidSlug(req.params.slug);
    const dir = getEpisodeDir(slug);
    if (!fs.existsSync(dir)) {
      return res.status(404).json({ error: `Episode "${slug}" not found.` });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Missing uploaded audio file.' });
    }

    const ext = path.extname(req.file.originalname || '').toLowerCase() || '.webm';
    for (const oldName of fs.readdirSync(dir)) {
      if (oldName.startsWith('raw-upload.')) {
        fs.rmSync(path.join(dir, oldName), { force: true });
      }
    }

    const rawDest = path.join(dir, `raw-upload${ext}`);
    fs.copyFileSync(tempPath, rawDest);

    const prepArgs = ['scripts/prep-audio.mjs', '--input', rawDest, '--slug', slug];
    if (String(req.body?.trimSilence) === 'true') {
      prepArgs.push('--trim-silence');
    }
    await runCommand(process.execPath, prepArgs, { capture: true, cwd: ROOT_DIR });

    const meta = readJsonIfExists(path.join(dir, 'meta.json'));
    const epPath = path.join(dir, 'episode.json');
    const episode = readJsonIfExists(epPath);
    if (episode && meta) {
      episode.durationSec = meta.durationSec;
      episode.audioSrc = meta.audioSrc;
      episode.captionsSrc = meta.captionsSrc;
      writeJson(epPath, episode);
    }

    res.json({ ok: true, meta, episode, cacheBust: Date.now() });
  } catch (err) {
    next(err);
  } finally {
    if (tempPath && fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { force: true });
    }
  }
});

app.post('/api/episodes/:slug/transcribe', async (req, res) => {
  let slug;
  try {
    slug = assertValidSlug(req.params.slug);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }

  const dir = getEpisodeDir(slug);
  if (!fs.existsSync(dir)) {
    return res.status(404).json({ error: `Episode "${slug}" not found.` });
  }
  if (activeJob) {
    return res.status(409).json({
      error: `Another ${activeJob.type} job is already running for "${activeJob.slug}".`,
    });
  }

  const model = req.body?.model === 'small.en' ? 'small.en' : 'base.en';
  const trimSilence = Boolean(req.body?.trimSilence);

  activeJob = { type: 'transcribe', slug };
  initNdjson(res);

  let aborted = false;
  let activeChild = null;
  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
      if (activeChild && !activeChild.killed) {
        activeChild.kill('SIGTERM');
      }
    }
  });

  try {
    const rawUpload = findRawUpload(dir);
    const mp3Path = path.join(dir, 'voiceover.mp3');
    const wavPath = path.join(dir, 'voiceover-16k.wav');

    if (trimSilence && rawUpload) {
      writeNdjson(res, { type: 'log', message: '[prep-audio] Re-normalizing with silence trim...' });
      await runCommand(
        process.execPath,
        ['scripts/prep-audio.mjs', '--input', rawUpload, '--slug', slug, '--trim-silence'],
        { capture: true, cwd: ROOT_DIR }
      );
      const meta = readJsonIfExists(path.join(dir, 'meta.json'));
      const epPath = path.join(dir, 'episode.json');
      const episode = readJsonIfExists(epPath);
      if (episode && meta) {
        episode.durationSec = meta.durationSec;
        writeJson(epPath, episode);
      }
    } else if (!fs.existsSync(wavPath)) {
      const sourceAudio = fs.existsSync(mp3Path) ? mp3Path : rawUpload;
      if (!sourceAudio) {
        throw new Error('No audio found for this episode. Record or upload a voiceover first.');
      }
      writeNdjson(res, { type: 'log', message: '[prep-audio] Preparing 16kHz Whisper WAV...' });
      await runCommand(
        process.execPath,
        ['scripts/prep-audio.mjs', '--input', sourceAudio, '--slug', slug],
        { capture: true, cwd: ROOT_DIR }
      );
    }

    const captionsJsonPath = path.join(dir, 'captions.json');
    const captionsSrtPath = path.join(dir, 'captions.srt');
    const pythonBin = resolvePythonBin();

    writeNdjson(res, { type: 'log', message: `[transcribe] Starting faster-whisper (${model})...` });

    await new Promise((resolve, reject) => {
      const child = spawn(
        pythonBin,
        [
          'scripts/transcribe.py',
          '--input',
          wavPath,
          '--out-json',
          captionsJsonPath,
          '--out-srt',
          captionsSrtPath,
          '--model',
          model,
          '--language',
          'en',
        ],
        { cwd: ROOT_DIR, windowsHide: true }
      );
      activeChild = child;

      const streamLines = (chunk) => {
        for (const line of chunk.toString().split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed) writeNdjson(res, { type: 'log', message: trimmed });
        }
      };

      child.stdout.on('data', streamLines);
      child.stderr.on('data', streamLines);
      child.on('error', reject);
      child.on('close', (code) => {
        activeChild = null;
        if (aborted) return reject(new Error('Transcription aborted by client.'));
        if (code === 0) resolve();
        else reject(new Error(`transcribe.py exited with code ${code}`));
      });
    });

    const captions = readJsonIfExists(captionsJsonPath, []);
    const captionsSrt = fs.existsSync(captionsSrtPath)
      ? fs.readFileSync(captionsSrtPath, 'utf8')
      : '';
    const meta = readJsonIfExists(path.join(dir, 'meta.json'));

    writeNdjson(res, {
      type: 'done',
      captions,
      captionsSrt,
      wordCount: captions.length,
      durationSec: meta?.durationSec ?? null,
    });
  } catch (err) {
    writeNdjson(res, { type: 'error', message: err.message });
  } finally {
    activeJob = null;
    if (!res.writableEnded) res.end();
  }
});

app.post('/api/episodes/:slug/media', mediaUpload.single('file'), async (req, res, next) => {
  const tempPath = req.file?.path;
  try {
    const slug = assertValidSlug(req.params.slug);
    const dir = getEpisodeDir(slug);
    if (!fs.existsSync(dir)) {
      return res.status(404).json({ error: `Episode "${slug}" not found.` });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Missing media file.' });
    }

    const kind = String(req.body?.kind || 'image');
    if (!['music', 'image', 'video'].includes(kind)) {
      return res.status(400).json({ error: `Invalid media kind "${kind}".` });
    }

    if (kind === 'music') {
      const musicOut = path.join(dir, 'music.mp3');
      const ffmpeg = resolveBinary('ffmpeg');
      await runCommand(
        ffmpeg,
        ['-y', '-i', tempPath, '-vn', '-ar', '44100', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '192k', musicOut],
        { capture: true, cwd: ROOT_DIR }
      );
      return res.json({ src: `episodes/${slug}/music.mp3`, cacheBust: Date.now() });
    }

    const assetsDir = path.join(dir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const safeName = sanitizeAssetFilename(req.file.originalname || `${kind}.bin`);

    if (kind === 'image') {
      const dest = path.join(assetsDir, safeName);
      fs.copyFileSync(tempPath, dest);
      return res.json({ src: `episodes/${slug}/assets/${safeName}` });
    }

    const mode = req.body?.mode === 'square' ? 'square' : 'vertical';
    const stem = path.basename(safeName, path.extname(safeName));
    const mp4Name = `${stem}.mp4`;
    const videoOut = path.join(assetsDir, mp4Name);

    await runCommand(
      process.execPath,
      ['scripts/prep-clip.mjs', '--input', tempPath, '--output', videoOut, '--mode', mode],
      { capture: true, cwd: ROOT_DIR }
    );

    return res.json({ src: `episodes/${slug}/assets/${mp4Name}` });
  } catch (err) {
    next(err);
  } finally {
    if (tempPath && fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { force: true });
    }
  }
});

app.post('/api/episodes/:slug/render', async (req, res) => {
  let slug;
  try {
    slug = assertValidSlug(req.params.slug);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }

  const dir = getEpisodeDir(slug);
  const epPath = path.join(dir, 'episode.json');
  if (!fs.existsSync(epPath)) {
    return res.status(404).json({ error: `Episode "${slug}" not found.` });
  }
  if (activeJob) {
    return res.status(409).json({
      error: `Another ${activeJob.type} job is already running for "${activeJob.slug}".`,
    });
  }

  if (req.body?.episode) {
    writeJson(epPath, req.body.episode);
  }
  if (req.body?.studio) {
    writeJson(path.join(dir, 'studio.json'), req.body.studio);
  }

  const episode = readJsonIfExists(epPath);
  const studio = readJsonIfExists(path.join(dir, 'studio.json'));
  const template = inferTemplate(episode, studio);
  const compositionId = template === 'faceless' ? 'FacelessShort' : 'ExplainerShort';
  const outRel = `out/${slug}.mp4`;
  const propsRel = `public/episodes/${slug}/episode.json`;

  activeJob = { type: 'render', slug };
  initNdjson(res);

  let aborted = false;
  let activeChild = null;
  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
      if (activeChild && !activeChild.killed) {
        activeChild.kill('SIGTERM');
      }
    }
  });

  try {
    const cliEntry = path.resolve(ROOT_DIR, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
    writeNdjson(res, {
      type: 'progress',
      phase: 'bundling',
      pct: 2,
      detail: `Starting ${compositionId} render...`,
    });

    await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [cliEntry, 'render', 'src/index.ts', compositionId, outRel, `--props=${propsRel}`],
        { cwd: ROOT_DIR, windowsHide: true }
      );
      activeChild = child;

      const handleOutput = (chunk) => {
        for (const rawLine of chunk.toString().split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line) continue;
          writeNdjson(res, { type: 'log', message: line });

          const bundleMatch = line.match(/Bundling\s+(\d+)%/i);
          if (bundleMatch) {
            const bPct = Math.round(Number(bundleMatch[1]) * 0.15);
            writeNdjson(res, {
              type: 'progress',
              phase: 'bundling',
              pct: bPct,
              detail: `Bundling ${bundleMatch[1]}%`,
            });
            continue;
          }

          const renderMatch = line.match(/Rendered\s+(\d+)\/(\d+)/i);
          if (renderMatch) {
            const cur = Number(renderMatch[1]);
            const total = Math.max(1, Number(renderMatch[2]));
            const rPct = 15 + Math.round((cur / total) * 65);
            writeNdjson(res, {
              type: 'progress',
              phase: 'rendering',
              pct: rPct,
              detail: `Rendered ${cur}/${total} frames`,
            });
            continue;
          }

          const encodeMatch = line.match(/Encoded\s+(\d+)\/(\d+)/i);
          if (encodeMatch) {
            const cur = Number(encodeMatch[1]);
            const total = Math.max(1, Number(encodeMatch[2]));
            const ePct = 80 + Math.round((cur / total) * 19);
            writeNdjson(res, {
              type: 'progress',
              phase: 'encoding',
              pct: ePct,
              detail: `Encoded ${cur}/${total} frames`,
            });
          }
        }
      };

      child.stdout.on('data', handleOutput);
      child.stderr.on('data', handleOutput);
      child.on('error', reject);
      child.on('close', (code) => {
        activeChild = null;
        if (aborted) return reject(new Error('Render aborted by client.'));
        if (code === 0) resolve();
        else reject(new Error(`Remotion render exited with code ${code}`));
      });
    });

    const outAbs = path.join(OUT_DIR, `${slug}.mp4`);
    const probe = await probeMedia(outAbs);
    const stat = fs.statSync(outAbs);

    writeNdjson(res, {
      type: 'done',
      output: {
        url: `/outputs/${slug}.mp4`,
        localPath: outRel,
        sizeBytes: stat.size,
        durationSec: Number(probe.durationSec.toFixed(2)),
        width: probe.videoStream?.width ?? 1080,
        height: probe.videoStream?.height ?? 1920,
      },
    });
  } catch (err) {
    writeNdjson(res, { type: 'error', message: err.message });
  } finally {
    activeJob = null;
    if (!res.writableEnded) res.end();
  }
});

app.use(
  '/episodes',
  express.static(EPISODES_DIR, {
    etag: false,
    lastModified: false,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-store');
    },
  })
);

app.use(
  '/outputs',
  express.static(OUT_DIR, {
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-store');
    },
  })
);

const serveWeb = process.argv.includes('--serve-web');
if (serveWeb && fs.existsSync(DIST_WEB_DIR)) {
  app.use(express.static(DIST_WEB_DIR));
  app.use((req, res, next) => {
    if (
      req.method === 'GET' &&
      !req.path.startsWith('/api') &&
      !req.path.startsWith('/episodes') &&
      !req.path.startsWith('/outputs')
    ) {
      return res.sendFile(path.join(DIST_WEB_DIR, 'index.html'));
    }
    return next();
  });
}

app.use((err, _req, res, _next) => {
  const status = err.statusCode || 500;
  res.status(status).json({ error: err.message || 'Internal server error' });
});

const port = Number(process.env.PORT || 4321);
app.listen(port, '127.0.0.1', () => {
  console.log(`[server] Shorts Studio API listening on http://127.0.0.1:${port}`);
});
