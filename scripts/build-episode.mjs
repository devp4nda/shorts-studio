import fs from 'node:fs';
import path from 'node:path';
import { runCommand } from './ffmpeg-utils.mjs';

function parseArgs(argv) {
  const args = {
    template: 'explainer',
    model: 'base.en',
    trimSilence: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--slug' && argv[i + 1]) {
      args.slug = argv[++i];
    } else if (token === '--audio' && argv[i + 1]) {
      args.audio = argv[++i];
    } else if (token === '--template' && argv[i + 1]) {
      args.template = argv[++i];
    } else if (token === '--model' && argv[i + 1]) {
      args.model = argv[++i];
    } else if (token === '--title' && argv[i + 1]) {
      args.title = argv[++i];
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
    'Usage: node scripts/build-episode.mjs --slug <slug> --audio <path> [--template explainer|faceless] [--model base.en] [--title "..."] [--trim-silence]'
  );
}

function resolvePythonBin() {
  const winVenv = path.resolve('.venv', 'Scripts', 'python.exe');
  if (fs.existsSync(winVenv)) return winVenv;
  const unixVenv = path.resolve('.venv', 'bin', 'python');
  if (fs.existsSync(unixVenv)) return unixVenv;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function buildStarterEpisode({ slug, template, title, meta }) {
  const total = Math.max(meta.durationSec || 6, 3);
  const t1 = Number((total * 0.34).toFixed(2));
  const t2 = Number((total * 0.68).toFixed(2));
  const tEnd = Number(total.toFixed(2));
  const heading = title || slug.replace(/[-_]+/g, ' ');

  if (template === 'faceless') {
    return {
      title: heading,
      hook: heading,
      audioSrc: meta.audioSrc,
      captionsSrc: meta.captionsSrc,
      durationSec: meta.durationSec,
      accentColor: '#F59E0B',
      musicVolume: 0.08,
      showSafeZones: false,
      scenes: [
        {
          id: 'scene-1',
          startSec: 0,
          endSec: t1,
          mediaType: 'card',
          label: 'THE HOOK',
          headline: heading,
          subtext: 'Replace this card with an image or 9:16 B-roll clip via prep-clip.',
          kenBurns: 'zoom-in',
          bgGradient: ['#0F172A', '#1E293B'],
        },
        {
          id: 'scene-2',
          startSec: t1,
          endSec: t2,
          mediaType: 'card',
          label: 'THE SHIFT',
          headline: 'Show the contrast or turning point',
          subtext: 'Drop scene media into public/episodes/<slug>/ and set mediaSrc.',
          kenBurns: 'pan-right',
          bgGradient: ['#111827', '#0F3B3E'],
        },
        {
          id: 'scene-3',
          startSec: t2,
          endSec: tEnd,
          mediaType: 'card',
          label: 'TAKEAWAY',
          headline: 'End with one clear idea',
          subtext: 'Sync scene timings to your transcribed captions.',
          kenBurns: 'zoom-out',
          bgGradient: ['#18181B', '#27272A'],
        },
      ],
    };
  }

  return {
    category: 'TECH EXPLAINER',
    title: heading,
    hook: 'Quick breakdown in under 30 seconds',
    audioSrc: meta.audioSrc,
    captionsSrc: meta.captionsSrc,
    durationSec: meta.durationSec,
    accentColor: '#10B981',
    musicVolume: 0.08,
    showSafeZones: false,
    steps: [
      {
        id: 'step-1',
        badge: '01 / PROBLEM',
        title: 'Spot the common pattern',
        startSec: 0,
        endSec: t1,
        codeLanguage: 'ts',
        code: '// Replace with your before-snippet\nconst mode = input === "fast" ? 1 : 0;',
      },
      {
        id: 'step-2',
        badge: '02 / BETTER WAY',
        title: 'Refactor for clarity',
        startSec: t1,
        endSec: t2,
        codeLanguage: 'ts',
        code: 'const MODE_MAP = { fast: 1, safe: 0 } as const;\nconst mode = MODE_MAP[input] ?? 0;',
      },
      {
        id: 'step-3',
        badge: '03 / WHY IT MATTERS',
        title: 'Key takeaways',
        startSec: t2,
        endSec: tEnd,
        bullets: [
          'Easier to read at a glance',
          'Simple to extend with new keys',
          'Predictable O(1) lookup',
        ],
      },
    ],
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.slug || !args.audio) {
    usage();
    process.exit(args.help ? 0 : 1);
  }

  if (args.template !== 'explainer' && args.template !== 'faceless') {
    throw new Error(`Invalid --template "${args.template}". Expected "explainer" or "faceless".`);
  }

  const prepAudioArgs = ['scripts/prep-audio.mjs', '--input', args.audio, '--slug', args.slug];
  if (args.trimSilence) {
    prepAudioArgs.push('--trim-silence');
  }

  await runCommand(process.execPath, prepAudioArgs);

  const episodeDir = path.resolve('public', 'episodes', args.slug);
  const wavPath = path.join(episodeDir, 'voiceover-16k.wav');
  const captionsJsonPath = path.join(episodeDir, 'captions.json');
  const captionsSrtPath = path.join(episodeDir, 'captions.srt');
  const metaPath = path.join(episodeDir, 'meta.json');
  const episodeJsonPath = path.join(episodeDir, 'episode.json');

  const pythonBin = resolvePythonBin();
  await runCommand(pythonBin, [
    'scripts/transcribe.py',
    '--input',
    wavPath,
    '--out-json',
    captionsJsonPath,
    '--out-srt',
    captionsSrtPath,
    '--model',
    args.model,
    '--language',
    'en',
  ]);

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

  if (fs.existsSync(episodeJsonPath)) {
    const existing = JSON.parse(fs.readFileSync(episodeJsonPath, 'utf8'));
    existing.durationSec = meta.durationSec;
    existing.audioSrc = meta.audioSrc;
    existing.captionsSrc = meta.captionsSrc;
    fs.writeFileSync(episodeJsonPath, `${JSON.stringify(existing, null, 2)}\n`, 'utf8');
    console.log(`[build-episode] Updated timing/sources in existing ${episodeJsonPath}`);
  } else {
    const starter = buildStarterEpisode({
      slug: args.slug,
      template: args.template,
      title: args.title,
      meta,
    });
    fs.writeFileSync(episodeJsonPath, `${JSON.stringify(starter, null, 2)}\n`, 'utf8');
    console.log(`[build-episode] Created starter props -> ${episodeJsonPath}`);
  }

  const compositionId = args.template === 'faceless' ? 'FacelessShort' : 'ExplainerShort';
  console.log('\nNext steps:');
  console.log('  1. Preview in Remotion Studio:  npm run dev');
  console.log(
    `  2. Render final MP4:           npm run render -- ${compositionId} out/${args.slug}.mp4 --props=public/episodes/${args.slug}/episode.json`
  );
}

main().catch((err) => {
  console.error(`[build-episode] Error: ${err.message}`);
  process.exit(1);
});
