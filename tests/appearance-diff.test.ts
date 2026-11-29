import test from 'node:test';
import assert from 'node:assert/strict';
import { appearanceChanges, appearanceDiffers, elementDiffers, restoreAppearanceKeys, restoreElement } from '../src/editor/appearance-diff.ts';
import { newTemplate, templateAppearance } from '../src/shared/templates.ts';

const base = () => templateAppearance(newTemplate('full-art'));

test('an unchanged appearance has no changes', () => {
  assert.deepEqual(appearanceChanges(base(), base()), []);
});

test('changes are grouped by the part of the frame they touch', () => {
  const current = { ...base(), fontFamily: 'Garamond', titleDivider: true, dividerLength: 60 };
  assert.deepEqual(appearanceChanges(current, base()).map(change => change.id), ['font', 'dividers']);
});

test('absent, undefined and empty values count as the same', () => {
  const current = { ...base(), symbolOverrides: {}, decorations: [], statsAppearance: {}, topEffect: undefined };
  assert.deepEqual(appearanceChanges(current, base()), []);
});

test('nested settings compare by value and ignore key order', () => {
  const right = { ...base(), topEffect: { height: 3, anchor: 'title' as const } };
  const same = { ...base(), topEffect: { anchor: 'title' as const, height: 3 } };
  assert.deepEqual(appearanceChanges(same, right), []);
  const changed = { ...base(), topEffect: { anchor: 'manual' as const, height: 4 } };
  assert.deepEqual(appearanceChanges(changed, right).map(change => change.id), ['shading']);
});

test('restoring a group sets its keys back to the base values', () => {
  const current = { ...base(), fontFamily: 'Garamond', titleDivider: true, shadeColor: '#000000' };
  const restored = restoreAppearanceKeys(current, base(), ['fontFamily', 'titleDivider']);
  assert.equal(restored.fontFamily, 'Georgia');
  assert.equal(restored.titleDivider, undefined);
  assert.equal(restored.shadeColor, '#000000');
  assert.equal(current.fontFamily, 'Garamond');
  assert.deepEqual(appearanceChanges(restored, base()).map(change => change.id), ['shading']);
});

test('a section differs only when its own settings change', () => {
  const current = { ...base(), fontFamily: 'Garamond' };
  assert.equal(appearanceDiffers(current, base(), ['fontFamily', 'textColor']), true);
  assert.equal(appearanceDiffers(current, base(), ['divider', 'accent']), false);
});

test('an element differs by its position, text style, colors and own settings', () => {
  const original = base();
  assert.equal(elementDiffers(original, base(), 'title'), false);
  const moved = { ...original, zones: { ...original.zones, title: { ...original.zones.title, x: original.zones.title.x + 3 } } };
  assert.equal(elementDiffers(moved, base(), 'title'), true);
  assert.equal(elementDiffers(moved, base(), 'rules'), false);
  assert.equal(elementDiffers({ ...original, textStyles: { rules: { size: 40 } } }, base(), 'rules'), true);
  assert.equal(elementDiffers({ ...original, autoTextColors: { statsBox: true } }, base(), 'stats'), true);
  assert.equal(elementDiffers({ ...original, autoTextColors: { statsBox: true } }, base(), 'title'), false);
  assert.equal(elementDiffers({ ...original, manaScale: 60 }, base(), 'title'), true);
  assert.equal(elementDiffers({ ...original, textStyles: { rules: { size: 40 } } }, base(), 'art'), false);
});

test('restoring an element leaves the rest of the frame untouched', () => {
  const original = base();
  const edited = {
    ...original, fontFamily: 'Garamond', manaScale: 60, autoTextColors: { title: true, rules: true },
    zones: { ...original.zones, title: { ...original.zones.title, x: 20 }, rules: { ...original.zones.rules, x: 20 } },
    textStyles: { title: { size: 30 }, rules: { size: 40 } }
  };
  const restored = restoreElement(edited, original, 'title');
  assert.equal(elementDiffers(restored, original, 'title'), false);
  assert.equal(elementDiffers(restored, original, 'rules'), true);
  assert.equal(restored.fontFamily, 'Garamond');
  assert.deepEqual(restored.textStyles, { rules: { size: 40 } });
  assert.equal(restored.autoTextColors?.rules, true);
});

test('an element font counts as a change of that element and is restored with it', () => {
  const original = base();
  const edited = { ...original, textStyles: { title: { fontFamily: 'Garamond' }, rules: { size: 40 } } };
  assert.equal(elementDiffers(edited, original, 'title'), true);
  assert.equal(elementDiffers(edited, original, 'type'), false);
  const restored = restoreElement(edited, original, 'title');
  assert.equal(elementDiffers(restored, original, 'title'), false);
  assert.deepEqual(restored.textStyles, { rules: { size: 40 } });
});
