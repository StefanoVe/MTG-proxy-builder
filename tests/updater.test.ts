import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { startMacUpdate, startWindowsUpdate } from '../src/main/install-update.ts';

const mac = process.platform === 'darwin';
const repoScripts = join(import.meta.dirname, '..', 'scripts');
const appName = 'MTG Proxy Builder.app';

type Route = { body: Buffer; status?: number; declaredLength?: number };

async function serve(routes: Record<string, Route>) {
  const server: Server = createServer((request, response) => {
    const route = routes[request.url ?? ''];
    if (!route) { response.writeHead(404).end(); return; }
    response.writeHead(route.status ?? 200, { 'Content-Length': route.declaredLength ?? route.body.length });
    response.end(route.body);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  return { base: `http://127.0.0.1:${port}`, close: () => new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections(); }) };
}

function writeApp(parent: string, version: string, marker: string) {
  const app = join(parent, appName);
  mkdirSync(join(app, 'Contents', 'MacOS'), { recursive: true });
  const executable = join(app, 'Contents', 'MacOS', 'Fake');
  writeFileSync(executable, `#!/bin/sh\necho "$(cat "$(dirname "$0")/../version")" > "${marker}"\n`);
  chmodSync(executable, 0o755);
  writeFileSync(join(app, 'Contents', 'version'), version);
  writeFileSync(join(app, 'Contents', 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleExecutable</key><string>Fake</string><key>CFBundleIdentifier</key><string>test.fake.updater</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>`);
  return app;
}

function makeDmg(root: string, version: string, marker: string) {
  const source = join(root, 'dmg-source');
  mkdirSync(source);
  const app = writeApp(source, version, marker);
  execFileSync('xattr', ['-w', 'com.apple.quarantine', '0081;00000000;Test;', app]);
  const dmg = join(root, 'update.dmg');
  execFileSync('hdiutil', ['create', '-quiet', '-srcfolder', source, '-format', 'UDZO', dmg]);
  return readFileSync(dmg);
}

async function until(condition: () => boolean, ms = 30_000) {
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) throw new Error('Timed out waiting for the updater.');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

function setup(t: test.TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'updater-test-'));
  const installDir = join(root, 'Applications');
  mkdirSync(installDir);
  const marker = join(root, 'launched');
  // The packaged app ships the script under process.resourcesPath/scripts.
  const resources = join(root, 'Resources');
  mkdirSync(join(resources, 'scripts'), { recursive: true });
  execFileSync('cp', [join(repoScripts, 'update-mac.sh'), join(resources, 'scripts', 'update-mac.sh')]);
  const previousResources = (process as { resourcesPath?: string }).resourcesPath;
  (process as { resourcesPath?: string }).resourcesPath = resources;
  const running = spawn('sleep', ['2'], { stdio: 'ignore' });
  t.after(() => {
    running.kill();
    (process as { resourcesPath?: string }).resourcesPath = previousResources;
  });
  return { root, installDir, marker, running };
}

function cleanup(root: string) { rmSync(root, { recursive: true, force: true }); }

// The script keeps its log and the Windows installer stays in the temp folder: remove what the tests created.
after(() => {
  for (const name of readdirSync(tmpdir())) {
    if (name.startsWith('mtg-proxy-builder-update-')) rmSync(join(tmpdir(), name), { recursive: true, force: true });
  }
});

function leftovers() {
  return readdirSync(tmpdir()).filter(name => name.startsWith('mtg-proxy-builder-update-') && !name.endsWith('.log'));
}

test('macOS: replaces the installed app after it exits, clears quarantine and relaunches it', { skip: !mac }, async t => {
  const { root, installDir, marker, running } = setup(t);
  t.after(() => cleanup(root));
  const app = writeApp(installDir, 'old', join(root, 'old-marker'));
  const dmg = makeDmg(root, 'new', marker);
  const server = await serve({ '/update.dmg': { body: dmg } });
  t.after(() => server.close());
  const before = leftovers().length;

  const progress: number[] = [];
  await startMacUpdate({ url: `${server.base}/update.dmg`, size: dmg.length }, app, running.pid!, fraction => progress.push(fraction));
  assert.ok(progress.length > 0);
  assert.equal(progress.at(-1), 1);
  assert.deepEqual(progress, [...progress].sort((a, b) => a - b));

  // The script is still waiting: the app is untouched while its process lives.
  assert.equal(readFileSync(join(app, 'Contents', 'version'), 'utf8'), 'old');
  await until(() => existsSync(marker));

  assert.equal(readFileSync(join(app, 'Contents', 'version'), 'utf8'), 'new');
  assert.equal(readFileSync(marker, 'utf8').trim(), 'new');
  assert.deepEqual(readdirSync(installDir), [appName]);
  assert.throws(() => execFileSync('xattr', ['-p', 'com.apple.quarantine', app], { stdio: 'pipe' }));
  await until(() => leftovers().length <= before);
});

test('macOS: keeps the old app and relaunches it when the DMG cannot be mounted', { skip: !mac }, async t => {
  const { root, installDir, marker, running } = setup(t);
  t.after(() => cleanup(root));
  const app = writeApp(installDir, 'old', marker);
  const corrupt = Buffer.from('this is not a disk image');
  const server = await serve({ '/update.dmg': { body: corrupt } });
  t.after(() => server.close());

  await startMacUpdate({ url: `${server.base}/update.dmg`, size: corrupt.length }, app, running.pid!);
  await until(() => existsSync(marker));

  assert.equal(readFileSync(join(app, 'Contents', 'version'), 'utf8'), 'old');
  assert.equal(readFileSync(marker, 'utf8').trim(), 'old');
  assert.deepEqual(readdirSync(installDir), [appName]);
});

test('macOS: keeps the old app when the DMG holds no application', { skip: !mac }, async t => {
  const { root, installDir, marker, running } = setup(t);
  t.after(() => cleanup(root));
  const app = writeApp(installDir, 'old', marker);
  const source = join(root, 'empty-source');
  mkdirSync(source);
  writeFileSync(join(source, 'readme.txt'), 'nothing to install');
  const dmgPath = join(root, 'empty.dmg');
  execFileSync('hdiutil', ['create', '-quiet', '-srcfolder', source, '-format', 'UDZO', dmgPath]);
  const dmg = readFileSync(dmgPath);
  const server = await serve({ '/update.dmg': { body: dmg } });
  t.after(() => server.close());

  await startMacUpdate({ url: `${server.base}/update.dmg`, size: dmg.length }, app, running.pid!);
  await until(() => existsSync(marker));

  assert.equal(readFileSync(join(app, 'Contents', 'version'), 'utf8'), 'old');
  assert.deepEqual(readdirSync(installDir), [appName]);
});

test('macOS: rejects an incomplete download without touching the app or leaving files behind', { skip: !mac }, async t => {
  const { root, installDir, running } = setup(t);
  t.after(() => cleanup(root));
  const app = writeApp(installDir, 'old', join(root, 'marker'));
  const body = Buffer.from('partial');
  const server = await serve({ '/update.dmg': { body } });
  t.after(() => server.close());
  const before = leftovers().length;

  await assert.rejects(startMacUpdate({ url: `${server.base}/update.dmg`, size: body.length + 100 }, app, running.pid!), /incomplete/);

  assert.equal(readFileSync(join(app, 'Contents', 'version'), 'utf8'), 'old');
  assert.equal(leftovers().length, before);
  assert.equal(existsSync(join(root, 'marker')), false);
});

test('macOS: rejects a failed HTTP response without leaving files behind', { skip: !mac }, async t => {
  const { root, installDir, running } = setup(t);
  t.after(() => cleanup(root));
  const app = writeApp(installDir, 'old', join(root, 'marker'));
  const server = await serve({});
  t.after(() => server.close());
  const before = leftovers().length;

  await assert.rejects(startMacUpdate({ url: `${server.base}/missing.dmg`, size: 10 }, app, running.pid!), /404/);

  assert.equal(readFileSync(join(app, 'Contents', 'version'), 'utf8'), 'old');
  assert.equal(leftovers().length, before);
});

test('Windows: runs the downloaded installer silently as a detached process', { skip: process.platform === 'win32' }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'updater-test-'));
  t.after(() => cleanup(root));
  const output = join(root, 'args');
  // A shell script stands in for the NSIS installer: it records how it was started.
  const installer = Buffer.from(`#!/bin/sh\nsleep 0.3\necho "$@" > "${output}"\n`);
  const server = await serve({ '/installer.exe': { body: installer } });
  t.after(() => server.close());

  const started = Date.now();
  await startWindowsUpdate({ url: `${server.base}/installer.exe`, size: installer.length });
  // spawn must not wait for the installer: it sleeps before writing its arguments.
  assert.ok(Date.now() - started < 5000);
  assert.equal(existsSync(output), false);

  await until(() => existsSync(output));
  assert.equal(readFileSync(output, 'utf8').trim(), '/S --updated --force-run');
});

test('Windows: rejects an incomplete installer download', async t => {
  const body = Buffer.from('partial');
  const server = await serve({ '/installer.exe': { body } });
  t.after(() => server.close());
  const before = leftovers().length;

  await assert.rejects(startWindowsUpdate({ url: `${server.base}/installer.exe`, size: body.length + 100 }), /incomplete/);
  assert.equal(leftovers().length, before);
});
