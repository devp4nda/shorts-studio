import { spawn } from 'node:child_process';
import path from 'node:path';

const serverEntry = path.resolve('server', 'index.mjs');
const viteBin = path.resolve('node_modules', 'vite', 'bin', 'vite.js');

const serverProc = spawn(process.execPath, [serverEntry], {
  stdio: 'inherit',
  windowsHide: true,
});

const viteProc = spawn(process.execPath, [viteBin], {
  stdio: 'inherit',
  windowsHide: true,
});

let shuttingDown = false;

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of [serverProc, viteProc]) {
    if (child.exitCode === null && !child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(exitCode), 250);
}

serverProc.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[dev-app] API server exited with code ${code}`);
    shutdown(code ?? 1);
  }
});

viteProc.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[dev-app] Vite dev server exited with code ${code}`);
    shutdown(code ?? 1);
  }
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('[dev-app] Shorts Studio starting -> http://localhost:5173 (API on http://127.0.0.1:4321)');
