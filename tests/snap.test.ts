import test from 'node:test';
import assert from 'node:assert/strict';
import { snapMove, snapResize } from '../src/editor/snap.ts';

test('move snaps the rect center to the card center', () => {
  const { rect, lines } = snapMove({ x: 39.5, y: 10, w: 20, h: 10 }, []);
  assert.equal(rect.x, 40);
  assert.deepEqual(lines.x, [50]);
});

test('move snaps an edge to another element and reports the line', () => {
  const { rect, lines } = snapMove({ x: 10, y: 30.4, w: 20, h: 10 }, [{ x: 60, y: 20, w: 20, h: 10 }]);
  assert.equal(rect.y, 30);
  assert.ok(lines.y.includes(30));
});

test('move does not snap beyond the threshold', () => {
  const { rect, lines } = snapMove({ x: 12, y: 13, w: 20, h: 10 }, []);
  assert.deepEqual(rect, { x: 12, y: 13, w: 20, h: 10 });
  assert.deepEqual(lines, { x: [], y: [] });
});

test('resize snaps only the moving edges', () => {
  const { rect } = snapResize({ x: 10, y: 10, w: 39.6, h: 20 }, 'se', []);
  assert.deepEqual(rect, { x: 10, y: 10, w: 40, h: 20 });
  const nw = snapResize({ x: 0.5, y: 10, w: 30, h: 20 }, 'nw', []);
  assert.deepEqual(nw.rect, { x: 0, y: 10, w: 30.5, h: 20 });
});
