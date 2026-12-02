import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/**
 * Search up to a fixed directory depth for a named executable under a root folder.
 * Used as a fallback when winget modified PATH after the current shell started.
 */
function findExecutableRecursive(dir, exeName, maxDepth = 4) {
  if (maxDepth < 0 || !fs.existsSync(dir)) return null;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === exeName.toLowerCase()) {
      return fullPath;
    }
    if (entry.isDirectory()) {
      const found = findExecutableRecursive(fullPath, exeName, maxDepth - 1);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Resolve an executable (such as 'ffmpeg' or 'ffprobe') from PATH or WinGet install locations.
 */
export function resolveBinary(name) {
  const isWin = process.platform === 'win32';
  const exeName = isWin && !name.endsWith('.exe') ? `${name}.exe` : name;

  try {
    const locator = isWin ? 'where.exe' : 'which';
    const result = execFileSync(locator, [name], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const firstMatch = result
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (firstMatch && fs.existsSync(firstMatch)) {
      return firstMatch;
    }
  } catch {
    // Fall back to WinGet paths below
  }

  if (isWin) {
    const localAppData = process.env.LOCALAPPDATA || '';
    const linkCandidate = path.join(localAppData, 'Microsoft', 'WinGet', 'Links', exeName);
    if (fs.existsSync(linkCandidate)) {
      return linkCandidate;
    }

    const packagesDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
    if (fs.existsSync(packagesDir)) {
      const ffmpegDirs = fs
        .readdirSync(packagesDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name.startsWith('Gyan.FFmpeg'));

      for (const dirEntry of ffmpegDirs) {
        const found = findExecutableRecursive(path.join(packagesDir, dirEntry.name), exeName, 4);
        if (found) return found;
      }
    }
  }

  throw new Error(
    `Could not locate "${name}". Ensure FFmpeg is installed and available on PATH (e.g. winget install Gyan.FFmpeg).`
  );
}

/**
 * Run a child process and resolve with { code, stdout, stderr }.
 * Rejects if the process exits with a non-zero status code.
 */
export function runCommand(cmd, args, options = {}) {
  const { capture = false, cwd = process.cwd() } = options;

  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';

    if (capture) {
      child.stdout?.on('data', (chunk) => {
        stdout += chunk.toString();
      });
      child.stderr?.on('data', (chunk) => {
        stderr += chunk.toString();
      });
    }

    child.on('error', (err) => {
      reject(new Error(`Failed to start "${cmd}": ${err.message}`));
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve({ code, stdout, stderr });
      } else {
        const detail = stderr.trim() || stdout.trim();
        reject(
          new Error(
            `"${path.basename(cmd)}" exited with code ${code}${detail ? `:\n${detail}` : ''}`
          )
        );
      }
    });
  });
}

/**
 * Inspect media streams and duration via ffprobe.
 */
export async function probeMedia(filePath) {
  const ffprobe = resolveBinary('ffprobe');
  const { stdout } = await runCommand(
    ffprobe,
    ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { capture: true }
  );

  const info = JSON.parse(stdout);
  const streams = Array.isArray(info.streams) ? info.streams : [];
  const format = info.format || {};
  const durationSec = Number.parseFloat(format.duration || '0') || 0;

  return {
    format,
    streams,
    durationSec,
    videoStream: streams.find((s) => s.codec_type === 'video') || null,
    audioStream: streams.find((s) => s.codec_type === 'audio') || null,
  };
}
