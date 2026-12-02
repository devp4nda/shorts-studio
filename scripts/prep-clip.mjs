import fs from 'node:fs';
import path from 'node:path';
import { resolveBinary, runCommand } from './ffmpeg-utils.mjs';

function parseArgs(argv) {
  const args = { mode: 'vertical' };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--input' && argv[i + 1]) {
      args.input = argv[++i];
    } else if (token === '--output' && argv[i + 1]) {
      args.output = argv[++i];
    } else if (token === '--mode' && argv[i + 1]) {
      args.mode = argv[++i];
    } else if (token === '--start' && argv[i + 1]) {
      args.start = argv[++i];
    } else if (token === '--duration' && argv[i + 1]) {
      args.duration = argv[++i];
    } else if (token === '--help' || token === '-h') {
      args.help = true;
    }
  }
  return args;
}

function usage() {
  console.log(
    'Usage: node scripts/prep-clip.mjs --input <video-path> --output <out-path> [--mode vertical|square] [--start <sec>] [--duration <sec>]'
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.input || !args.output) {
    usage();
    process.exit(args.help ? 0 : 1);
  }

  if (args.mode !== 'vertical' && args.mode !== 'square') {
    throw new Error(`Invalid --mode "${args.mode}". Expected "vertical" or "square".`);
  }

  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input video file not found: ${inputPath}`);
  }

  const outputPath = path.resolve(args.output);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const vf =
    args.mode === 'vertical'
      ? 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1'
      : 'scale=960:960:force_original_aspect_ratio=increase,crop=960:960,setsar=1';

  const ffmpegArgs = ['-y'];
  if (args.start) {
    ffmpegArgs.push('-ss', String(args.start));
  }
  ffmpegArgs.push('-i', inputPath);
  if (args.duration) {
    ffmpegArgs.push('-t', String(args.duration));
  }
  ffmpegArgs.push(
    '-vf',
    vf,
    '-r',
    '30',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-preset',
    'medium',
    '-crf',
    '20',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    outputPath
  );

  const ffmpeg = resolveBinary('ffmpeg');
  console.log(`[prep-clip] Reframing (${args.mode}) -> ${outputPath}`);
  await runCommand(ffmpeg, ffmpegArgs);
  console.log(`[prep-clip] Done: ${outputPath}`);
}

main().catch((err) => {
  console.error(`[prep-clip] Error: ${err.message}`);
  process.exit(1);
});
