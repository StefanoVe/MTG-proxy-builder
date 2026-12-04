import assert from 'node:assert/strict';
import test from 'node:test';
import { artToDisplay, boxToDisplay, placeBox, turnOf, zoneToWork } from '../src/shared/reconstruction/orientation.ts';
import type { Recipe, TextBox } from '../src/shared/reconstruction/types.ts';

const portrait = { landscape: false } as Recipe;
const box = (extra: Partial<TextBox> = {}): TextBox => ({ x: 0.1, y: 0.2, w: 0.3, h: 0.1, ...extra }) as TextBox;
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('a portrait recipe shown landscape turns clockwise and zones round-trip', () => {
  const turn = turnOf(portrait, true);
  assert.equal(turn, 'cw');
  assert.equal(turnOf(portrait, false), undefined);
  const zone = artToDisplay({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, turn);
  assert.deepEqual(zone, { x: 100 - 20 - 40, y: 10, w: 40, h: 30 });
  const work = zoneToWork(zone, turn);
  close(work.x, 10); close(work.y, 20); close(work.w, 30); close(work.h, 40);
});

test('a text box placed on a displayed zone reads back as the same zone, rotated or not', () => {
  for (const rotation of [undefined, -90, 90, 180]) {
    const source = box({ rotation });
    const zone = boxToDisplay(portrait, source, 'cw');
    const placed = placeBox(portrait, source, zone, 'cw');
    for (const key of ['x', 'y', 'w', 'h'] as const) close(placed[key], source[key]);
  }
});
