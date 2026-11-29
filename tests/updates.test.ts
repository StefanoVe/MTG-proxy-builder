import assert from 'node:assert/strict';
import test from 'node:test';
import { checkForUpdate, findUpdateAsset } from '../src/main/updates.ts';

test('compares the numeric app version in GitHub release tags', async t => {
  let tag = 'v0.10.0-build.25';
  t.mock.method(globalThis, 'fetch', async () => Response.json({ tag_name: tag }));

  assert.equal(await checkForUpdate('0.9.9'), '0.10.0');
  assert.equal(await checkForUpdate('0.10.0'), null);
  assert.equal(await checkForUpdate('1.0.0'), null);

  tag = 'v2.0.0';
  assert.equal(await checkForUpdate('1.99.99'), '2.0.0');
  tag = 'v2.0.0-rc.1';
  assert.equal(await checkForUpdate('1.99.99'), null);
});

test('silently skips unsuccessful and unpublished release responses', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }));
  assert.equal(await checkForUpdate('0.9.9'), null);

  fetch.mock.mockImplementationOnce(async () => Response.json({ tag_name: 'v2.0.0', prerelease: true }));
  assert.equal(await checkForUpdate('0.9.9'), null);

  fetch.mock.mockImplementationOnce(async () => { throw new TypeError('Failed to fetch'); });
  assert.equal(await checkForUpdate('0.9.9'), null);
});

test('picks the dmg matching the architecture from the official release only', async t => {
  const base = 'https://github.com/StefanoVe/mtg-proxy-builder/releases/download/v1.0.0-build.1/';
  let assets: unknown[] = [
    { name: 'App-1.0.0-x64.dmg', browser_download_url: `${base}App-1.0.0-x64.dmg`, size: 5 },
    { name: 'App-1.0.0-arm64.dmg', browser_download_url: `${base}App-1.0.0-arm64.dmg`, size: 7 }
  ];
  t.mock.method(globalThis, 'fetch', async () => Response.json({ tag_name: 'v1.0.0-build.1', assets }));
  assert.deepEqual(await findUpdateAsset('-arm64.dmg'), { url: `${base}App-1.0.0-arm64.dmg`, size: 7 });
  assert.equal(await findUpdateAsset('-ia32.dmg'), null);

  assets = [...assets, { name: 'App-1.0.0-x64.exe', browser_download_url: `${base}App-1.0.0-x64.exe`, size: 9 }];
  assert.deepEqual(await findUpdateAsset('-x64.exe'), { url: `${base}App-1.0.0-x64.exe`, size: 9 });

  assets = [{ name: 'App-1.0.0-arm64.dmg', browser_download_url: 'https://evil.example/App-arm64.dmg', size: 7 }];
  assert.equal(await findUpdateAsset('-arm64.dmg'), null);
});

test('accepts the repository URL in the letter case GitHub returns', async t => {
  const url = 'https://github.com/StefanoVe/MTG-proxy-builder/releases/download/v1.0.0-build.1/MTG.Proxy.Builder-1.0.0-arm64.dmg';
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    tag_name: 'v1.0.0-build.1', assets: [{ name: 'MTG.Proxy.Builder-1.0.0-arm64.dmg', browser_download_url: url, size: 7 }]
  }));
  assert.deepEqual(await findUpdateAsset('-arm64.dmg'), { url, size: 7 });
});
