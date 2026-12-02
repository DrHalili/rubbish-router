// Poll the local server modules and preserve the startup environment on restart.
import { spawn } from 'node:child_process';
import { unwatchFile, watchFile } from 'node:fs';
import { fileURLToPath } from 'node:url';

const files = [
  './app-server.mjs',
  './scan-document.mjs',
  './render-scan-pdf.js',
  './research-state.mjs',
  './public/assets/lifecycle.mjs',
  './public/assets/packaging-impact.mjs',
  './public/assets/product-impact.mjs',
].map(path => fileURLToPath(new URL(path, import.meta.url)));

let child;
let pending;
let restart = false;
let stopping = false;

function start() {
  child = spawn(process.execPath, [files[0]], { stdio: 'inherit' });
  child.once('error', error => console.error(`Could not start the local server: ${error.message}`));
  child.once('close', () => {
    child = undefined;
    if (restart && !stopping) {
      restart = false;
      start();
    }
  });
}

function changed(previous, current) {
  if (previous.mtimeMs === current.mtimeMs && previous.ino === current.ino) return;
  clearTimeout(pending);
  pending = setTimeout(() => {
    if (stopping) return;
    console.log('Server code changed. Restarting the local preview…');
    if (child) {
      restart = true;
      child.kill('SIGTERM');
    } else {
      start();
    }
  }, 150);
}

for (const file of files) watchFile(file, { interval: 500 }, changed);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    stopping = true;
    clearTimeout(pending);
    for (const file of files) unwatchFile(file);
    child?.kill('SIGTERM');
  });
}

start();
