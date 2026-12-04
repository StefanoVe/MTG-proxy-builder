import { app } from 'electron';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { ccContentType, fixCcBytes, validateCcBytes } from '../shared/reconstruction/cc-bytes.js';
import { ccOrigin, ccSha, isAllowedCcPath } from '../shared/reconstruction/source.js';
import { atomicWrite, imageResponse } from './storage.js';

const sizeLimit = 8 * 1024 * 1024;
const pending = new Map<string, Promise<Buffer>>();

async function readLimited(response: Response) {
  const length = Number(response.headers.get('content-length') ?? 0);
  if (length > sizeLimit || !response.body) throw new Error('Download too large');
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.length;
    if (total > sizeLimit) throw new Error('Download too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function ccBytes(path: string) {
  const base = resolve(app.getPath('userData'), 'cardconjurer', ccSha);
  const file = resolve(base, path);
  if (!file.startsWith(base + sep)) throw new Error('Path escapes cache');
  const cached = await readFile(file).catch(() => undefined);
  if (cached && validateCcBytes(path, cached)) return cached;
  const response = await fetch(ccOrigin + path.split('/').map(encodeURIComponent).join('/'), { redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  const bytes = await readLimited(response);
  if (!validateCcBytes(path, bytes)) throw new Error('Download invalid');
  await mkdir(dirname(file), { recursive: true });
  await atomicWrite(file, bytes);
  return bytes;
}

async function ccResponse(url: URL) {
  let path: string;
  try {
    path = url.pathname.split('/').slice(1).map(decodeURIComponent).join('/');
  } catch {
    return new Response(null, { status: 404 });
  }
  if (!isAllowedCcPath(path)) return new Response(null, { status: 404 });
  try {
    let download = pending.get(path);
    if (!download) {
      download = ccBytes(path).finally(() => pending.delete(path));
      pending.set(path, download);
    }
    return new Response(new Uint8Array(fixCcBytes(path, await download)), {
      headers: { 'Content-Type': ccContentType(path), 'Cache-Control': 'private, max-age=86400', 'Access-Control-Allow-Origin': '*' }
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}

export function assetResponse(request: Request) {
  const url = new URL(request.url);
  return url.host === 'cardconjurer' ? ccResponse(url) : imageResponse(request);
}
