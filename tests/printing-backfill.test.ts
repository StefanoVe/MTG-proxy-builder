import test from 'node:test';
import assert from 'node:assert/strict';
import { blankCard, createCard, createProject } from '../src/shared/model.ts';
import { backfillPrinting } from '../src/main/printing-backfill.ts';

const meta = { frame: '2015', frameEffects: [], borderColor: 'black', fullArt: false, layout: 'normal', rarity: 'common',
  setCode: 'lea', lang: 'en', collectorNumber: '1', promoTypes: [], faces: [{ typeLine: 'Instant' }] };

test('backfill adds printing and flavor to old catalog cards only', async () => {
  const old = createCard({ ...blankCard, name: 'Bolt', printingId: 'p1' });
  const done = createCard({ ...blankCard, name: 'Done', printingId: 'p2', printing: meta });
  const custom = createCard({ ...blankCard, name: 'Custom' });
  const project = { ...createProject('Deck'), cards: [old, done, custom] };
  const asked: string[] = [];
  const patched = await backfillPrinting(project, async id => { asked.push(id); return { printing: meta, flavor: 'Zap.' }; });
  assert.deepEqual(asked, ['p1']);
  assert.deepEqual(patched?.cards[0].source.printing, meta);
  assert.equal(patched?.cards[0].source.flavor, 'Zap.');
  assert.equal(patched?.cards[0].fields.flavor, 'Zap.');
  assert.equal(patched?.cards[0].frame.kind, 'printing');
  assert.equal(patched?.cards[1], done);
  assert.equal(patched?.cards[2], custom);
});

test('backfill keeps an edited flavor, is idempotent and swallows fetch errors', async () => {
  const edited = createCard({ ...blankCard, name: 'Bolt', printingId: 'p1' });
  edited.fields = { ...edited.fields, flavor: 'Mine' };
  const project = { ...createProject('Deck'), cards: [edited] };
  const patched = await backfillPrinting(project, async () => ({ printing: meta, flavor: 'Zap.' }));
  assert.equal(patched?.cards[0].fields.flavor, 'Mine');
  assert.equal(await backfillPrinting(patched!, async () => { throw new Error('unreachable'); }), null);
  assert.equal(await backfillPrinting(project, async () => { throw new Error('offline'); }), null);
  assert.equal(await backfillPrinting(project, async () => null), null);
});

test('backfill refreshes a saved printing without promoTypes and keeps its side', async () => {
  const old = createCard({ ...blankCard, name: 'Old', printingId: 'p9', printing: { ...meta, promoTypes: undefined, side: 1 } as never });
  const project = { ...createProject('Deck'), cards: [old] };
  const patched = await backfillPrinting(project, async () => ({ printing: { ...meta, promoTypes: ['universesbeyond'] }, flavor: '' }));
  assert.deepEqual(patched?.cards[0].source.printing?.promoTypes, ['universesbeyond']);
  assert.equal(patched?.cards[0].source.printing?.side, 1);
});
