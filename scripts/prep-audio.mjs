import fs from 'node:fs';
import path from 'node:path';
import { probeMedia, resolveBinary, runCommand } from './ffmpeg-utils.mjs';

function parseArgs(argv) {
  const args = { trimSilence: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--input' && argv[i + 1]) {
      args.input = argv[++i];
    } else if (token === '--slug' && argv[i + 1]) {
      args.slug = argv[++i];
    } else if (token === '--trim-silence') {
      args.trimSilence = true;
    } else if (token === '--help' || token === '-h') {
      args.help = true;
    }
  }
  return args;
}

function usage() {
  console.log(
    'Usage: node scripts/prep-audio.mjs --input <path> --slug <slug> [--trim-silence]'
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.input || !args.slug) {
    usage();
    process.exit(args.help ? 0 : 1);
  }

  const slug = args.slug.trim();
  if (!/^[a-z0-9][a-z0-9-_]*$/i.test(slug)) {
    throw new Error(`Invalid slug "${slug}". Use letters, numbers, hyphens, or underscores.`);
  }

  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input audio file not found: ${inputPath}`);
  }

  const episodeDir = path.resolve('public', 'episodes', slug);
  fs.mkdirSync(episodeDir, { recursive: true });

  const mp3Out = path.join(episodeDir, 'voiceover.mp3');
  const wavOut = path.join(episodeDir, 'voiceover-16k.wav');
  const metaOut = path.join(episodeDir, 'meta.json');

  const filters = [];
  if (args.trimSilence) {
    filters.push('silenceremove=start_periods=1:start_silence=0.15:start_threshold=-45dB');
  }
  filters.push('highpass=f=80', 'loudnorm=I=-16:TP=-1.5:LRA=11');
  const filterChain = filters.join(',');

  const ffmpeg = resolveBinary('ffmpeg');

  console.log(`[prep-audio] Processing ${path.basename(inputPath)} -> ${mp3Out}`);
  await runCommand(ffmpeg, [
    '-y',
    '-i',
    inputPath,
    '-vn',
    '-af',
    filterChain,
    '-ar',
    '44100',
    '-ac',
    '2',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '192k',
    mp3Out,
  ]);

  // Derive Whisper 16kHz mono WAV from the final normalized MP3 so timestamps stay aligned.
  console.log(`[prep-audio] Creating Whisper 16kHz WAV -> ${wavOut}`);
  await runCommand(ffmpeg, [
    '-y',
    '-i',
    mp3Out,
    '-ar',
    '16000',
    '-ac',
    '1',
    '-c:a',
    'pcm_s16le',
    wavOut,
  ]);

  const probe = await probeMedia(mp3Out);
  const durationSec = Number(probe.durationSec.toFixed(3));

  const meta = {
    slug,
    durationSec,
    sourceFile: path.basename(inputPath),
    createdAt: new Date().toISOString(),
    audioSrc: `episodes/${slug}/voiceover.mp3`,
    captionsSrc: `episodes/${slug}/captions.json`,
  };

  fs.writeFileSync(metaOut, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  console.log(`[prep-audio] Wrote ${metaOut} (${durationSec}s)`);
}

main().catch((err) => {
  console.error(`[prep-audio] Error: ${err.message}`);
  process.exit(1);
});
