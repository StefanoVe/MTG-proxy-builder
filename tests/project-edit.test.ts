import test from 'node:test';
import assert from 'node:assert/strict';
import { blankCard, createCard, createProject, defaultZones } from '../src/shared/model.ts';
import type { Card } from '../src/shared/model.ts';
import {
  changePrinting, copyCardStyle, customCard, deleteFrameSet, deletePreset, mergePatch, newAssetRefs, patchCardSide, patchProject, resetCardSide, upsertFrameSet, upsertPreset
} from '../src/shared/project-edit.ts';

const image = 'a'.repeat(64);
const other = 'b'.repeat(64);
const card = (name: string): Card => createCard({ ...blankCard, name });
const twoFaced = (): Card => createCard({ ...blankCard, name: 'Front', printingId: 'p', images: { front: image, back: other }, faceNames: ['Front', 'Back'],
  details: { rarity: 'rare', lang: 'en', flavor: '', faces: [
    { name: 'Front', mana: '', type: 'Creature', rules: '', flavor: '', artist: '', power: '1', toughness: '1', loyalty: '', defense: '' },
    { name: 'Back', mana: '', type: 'Land', rules: 'T: add G', flavor: '', artist: '', power: '', toughness: '', loyalty: '', defense: '' }] } });

test('merge patch merges objects, deletes nulls and replaces arrays', () => {
  assert.deepEqual(mergePatch({ a: { b: 1, c: 2 }, d: [1, 2] }, { a: { b: null, e: 3 }, d: [9] }), { a: { c: 2, e: 3 }, d: [9] });
  assert.deepEqual(mergePatch({ a: 1 }, JSON.parse('{"__proto__":{"x":1}}')), { a: 1 });
});

test('patching a card edits fields and validates the result', () => {
  const base = card('Bolt');
  const next = patchCardSide(base, false, { fields: { rules: 'Deal 3 damage.' }, count: 4, hiddenZones: ['artist'] });
  assert.equal(next.fields.rules, 'Deal 3 damage.');
  assert.equal(next.fields.name, 'Bolt');
  assert.equal(next.count, 4);
  assert.throws(() => patchCardSide(base, false, { count: 0 }));
  assert.throws(() => patchCardSide(base, false, { id: 'x' }), /Unknown card keys: id/);
  assert.throws(() => patchCardSide(base, false, { source: { name: 'x' } }), /Unknown card source keys/);
  assert.throws(() => patchCardSide(base, true, {}), /no back face/);
});

test('a frame of another kind replaces the old one and the same kind merges', () => {
  const base = card('Bolt');
  const template = patchCardSide(base, false, { frame: { kind: 'template', template: 'full-art' } });
  assert.deepEqual(template.frame, { kind: 'template', template: 'full-art' });
  const printing = patchCardSide(template, false, { frame: { kind: 'printing' } });
  assert.deepEqual(printing.frame, { kind: 'printing' });
  const tinted = patchCardSide(base, false, { frame: { kind: 'modern', tone: 'red' } });
  assert.deepEqual(patchCardSide(tinted, false, { frame: { kind: 'modern', tone: 'blue' } }).frame, { kind: 'modern', tone: 'blue' });
});

test('the back face is patched through a materialized side', () => {
  const base = twoFaced();
  const next = patchCardSide(base, true, { fields: { rules: 'Changed' }, frame: { kind: 'modern', tone: 'green' } });
  assert.equal(next.backSide?.fields.name, 'Back');
  assert.equal(next.backSide?.fields.rules, 'Changed');
  assert.equal(next.fields.rules, base.fields.rules);
  assert.throws(() => patchCardSide(base, true, { count: 2 }), /Unknown back side keys/);
  assert.equal(resetCardSide(next, true).backSide, undefined);
});

test('project patch edits settings and rejects unknown keys', () => {
  const project = { ...createProject('A'), cards: [card('X')] };
  const next = patchProject(project, { name: 'B', frame: { kind: 'template', template: 'extended-art' } });
  assert.equal(next.name, 'B');
  assert.equal(next.frame?.kind, 'template');
  assert.equal(patchProject(next, { frame: null }).frame, undefined);
  assert.throws(() => patchProject(project, { cards: [] }), /Unknown project keys/);
});

test('presets and frame sets are created, updated and deleted with their references', () => {
  let project = createProject('P');
  const created = upsertPreset(project, { name: 'Mine', asset: image, zones: defaultZones, textColor: '#000000' });
  project = { ...created.project, frame: { kind: 'preset', id: created.preset.id } };
  assert.equal(upsertPreset(project, { ...created.preset, name: 'Renamed' }).project.presets[0].name, 'Renamed');
  assert.equal(deletePreset(project, created.preset.id).frame, undefined);
  assert.throws(() => deletePreset(project, crypto.randomUUID()), /not found/);

  const set = upsertFrameSet(project, { name: 'Set', assets: { W: image }, mix: false, zones: defaultZones });
  const withCard = { ...set.project, cards: [{ ...card('Y'), frame: { kind: 'color-set' as const, set: set.frameSet } }] };
  const updated = upsertFrameSet(withCard, { ...set.frameSet, assets: { W: other } });
  const frame = updated.project.cards[0].frame;
  assert.equal(frame.kind === 'color-set' && frame.set.assets.W, other);
  assert.throws(() => upsertFrameSet(project, { name: 'Empty', assets: {}, mix: false, zones: defaultZones }));
  assert.equal(deleteFrameSet({ ...updated.project, frame: { kind: 'color-set', id: set.frameSet.id } }, set.frameSet.id).frame, undefined);
});

test('custom cards, printing changes and style copies', () => {
  const custom = customCard({ count: 2, fields: { name: 'Token', power: '1' }, orientation: 'landscape' });
  assert.equal(custom.fields.name, 'Token');
  assert.equal(custom.source.orientation, 'landscape');
  assert.equal(custom.count, 2);
  assert.throws(() => customCard({ count: 0 }));

  const edited = { ...twoFaced(), fields: { ...twoFaced().fields, name: 'My Name' } };
  const next = { ...edited.source, printingId: 'q', name: 'Front 2' };
  assert.equal(changePrinting(edited, next).fields.name, 'My Name');
  assert.equal(changePrinting(twoFaced(), next).fields.name, 'Front 2');

  const styled = patchCardSide(card('S'), false, { frame: { kind: 'modern', tone: 'black' }, hiddenZones: ['artist'] });
  const copied = copyCardStyle(styled, false, card('T'), false);
  assert.deepEqual(copied.frame, { kind: 'modern', tone: 'black' });
  assert.deepEqual(copied.hiddenZones, ['artist']);
  assert.equal(copied.fields.name, 'T');
});

test('asset references are collected and diffed', () => {
  const before = { ...createProject(), cards: [{ ...card('A'), art: image }] };
  const after = { ...before, cards: [{ ...before.cards[0], art: other }] };
  assert.deepEqual(newAssetRefs(before, after), [other]);
  assert.deepEqual(newAssetRefs(after, after), []);
});

test('editing fields of a catalog card keeps its original frame', () => {
  const base = createCard({ ...blankCard, name: 'Bolt', printingId: 'p', images: { front: image }, flavor: 'Zap.' });
  assert.deepEqual(base.frame, { kind: 'printing' });
  assert.equal(base.fields.flavor, 'Zap.');
  const edited = patchCardSide(base, false, { fields: { rules: 'New text', flavor: 'Changed' }, textAlignOverrides: { rules: 'center' } });
  assert.deepEqual(edited.frame, { kind: 'printing' });
  assert.equal(edited.fields.flavor, 'Changed');
});
