import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { chmod, copyFile, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import type { UpdateAsset } from './updates.js';

async function download(asset: UpdateAsset, file: string) {
  const response = await fetch(asset.url, { signal: AbortSignal.timeout(10 * 60_000) });
  if (!response.ok || !response.body) throw new Error(`Update download failed (${response.status}).`);
  await pipeline(Readable.fromWeb(response.body as WebReadableStream), createWriteStream(file, { mode: 0o755 }));
  if ((await stat(file)).size !== asset.size) throw new Error('Downloaded update is incomplete.');
}

// The regular NSIS installer replaces the app and relaunches it; it runs as its own process.
export async function startWindowsUpdate(asset: UpdateAsset) {
  const work = await mkdtemp(join(tmpdir(), 'mtg-proxy-builder-update-'));
  try {
    const installer = join(work, 'installer.exe');
    await download(asset, installer);
    spawn(installer, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
  } catch (error) {
    await rm(work, { recursive: true, force: true });
    throw error;
  }
}

// scripts/update-mac.sh ships inside the app (extraResources). It runs detached from a copy in the
// temp folder because replacing the app deletes the bundled file. curl/fetch downloads carry no
// quarantine attribute, so Gatekeeper does not prompt for the new copy.
export async function startMacUpdate(asset: UpdateAsset, appPath: string, pid: number) {
  const work = await mkdtemp(join(tmpdir(), 'mtg-proxy-builder-update-'));
  try {
    const dmg = join(work, 'update.dmg');
    await download(asset, dmg);
    const script = join(work, 'update-mac.sh');
    await copyFile(join(process.resourcesPath, 'scripts', 'update-mac.sh'), script);
    await chmod(script, 0o700);
    spawn('/bin/sh', [script, String(pid), appPath, dmg], { detached: true, stdio: 'ignore' }).unref();
  } catch (error) {
    await rm(work, { recursive: true, force: true });
    throw error;
  }
}
