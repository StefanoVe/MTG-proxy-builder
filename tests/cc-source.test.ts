import assert from 'node:assert/strict';
import test from 'node:test';
import { ccURL, isAllowedCcPath } from '../src/shared/reconstruction/source.ts';
import { validateCcBytes } from '../src/shared/reconstruction/cc-bytes.ts';

test('isAllowedCcPath accepts frame, font and set symbol paths', () => {
  assert.ok(isAllowedCcPath('img/frames/m15/regular/m15FrameW.png'));
  assert.ok(isAllowedCcPath('fonts/beleren-b.ttf'));
  assert.ok(isAllowedCcPath('fonts/Gill Sans Medium Italic.otf'));
  assert.ok(isAllowedCcPath('fonts/PlantinMTProRg.woff2'));
  assert.ok(isAllowedCcPath('data/images/setSymbols/m15.svg'));
});

test('isAllowedCcPath rejects traversal, extensions and absolute paths', () => {
  assert.ok(!isAllowedCcPath('img/../package.json'));
  assert.ok(!isAllowedCcPath('img/frames/../../secret.png'));
  assert.ok(!isAllowedCcPath('img/frames/a.js'));
  assert.ok(!isAllowedCcPath('img/frames/a.png.js'));
  assert.ok(!isAllowedCcPath('/img/frames/a.png'));
  assert.ok(!isAllowedCcPath('js/frames/packBattle.js'));
  assert.ok(!isAllowedCcPath('img//frames/a.png'));
  assert.ok(!isAllowedCcPath('https://example.com/a.png'));
});

test('ccURL encodes each segment', () => {
  assert.equal(ccURL('fonts/Gill Sans Bold Italic.otf'), 'proxy-asset://cardconjurer/fonts/Gill%20Sans%20Bold%20Italic.otf');
});

test('validateCcBytes checks signatures by extension', () => {
  const bytes = (...values: number[]) => new Uint8Array(values);
  const text = (value: string) => new TextEncoder().encode(value);
  assert.ok(validateCcBytes('img/a.png', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0)));
  assert.ok(!validateCcBytes('img/a.png', text('<html>')));
  assert.ok(validateCcBytes('img/a.svg', text('<svg xmlns="x"></svg>')));
  assert.ok(validateCcBytes('img/a.svg', text('﻿ <?xml version="1.0"?>\n<!-- c -->\n<svg width="1"/>')));
  assert.ok(!validateCcBytes('img/a.svg', text('<html><svg></svg></html>')));
  assert.ok(validateCcBytes('fonts/a.ttf', bytes(0, 1, 0, 0, 9)));
  assert.ok(validateCcBytes('fonts/a.ttf', text('true')));
  assert.ok(validateCcBytes('fonts/a.otf', text('OTTO')));
  assert.ok(!validateCcBytes('fonts/a.otf', bytes(0, 1, 0, 0)));
  assert.ok(validateCcBytes('fonts/a.woff', text('wOFF')));
  assert.ok(validateCcBytes('fonts/a.woff2', text('wOF2')));
  assert.ok(!validateCcBytes('fonts/a.woff2', text('wOFF')));
  assert.ok(!validateCcBytes('fonts/a.exe', text('MZ')));
});
