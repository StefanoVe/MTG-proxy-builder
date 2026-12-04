import { spawn, spawnSync } from 'node:child_process';
import { watch } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const electronBin = createRequire(import.meta.url)('electron');
const localBin = (name) => fileURLToPath(new URL(`../node_modules/.bin/${name}`, import.meta.url));

const initial = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
if (initial.status !== 0) process.exit(initial.status ?? 1);

const watchers = [
  spawn(localBin('tsc'), ['-p', 'tsconfig.main.json', '--watch', '--preserveWatchOutput'], { cwd: root, stdio: 'inherit' }),
  spawn(localBin('vite'), ['build', '--watch'], { cwd: root, stdio: 'inherit' })
];

let app = null;

function launchApp() {
  const child = spawn(electronBin, ['.'], { cwd: root, stdio: 'inherit' });
  app = child;
  child.on('exit', () => {
    if (app === child) shutdown();
  });
}

function restartApp() {
  const old = app;
  app = null;
  if (!old) return launchApp();
  old.once('exit', launchApp);
  old.kill();
}

function shutdown() {
  for (const watcher of watchers) watcher.kill();
  if (app) app.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Ignore the events produced by the first builds, which run right after startup.
let armed = false;
setTimeout(() => (armed = true), 3000);

let timer;
for (const dir of ['dist', 'dist-main']) {
  watch(new URL(`../${dir}/`, import.meta.url), { recursive: true }, () => {
    if (!armed) return;
    clearTimeout(timer);
    timer = setTimeout(restartApp, 300);
  });
}

launchApp();
