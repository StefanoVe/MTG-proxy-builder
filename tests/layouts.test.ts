import test from 'node:test';
import assert from 'node:assert/strict';
import { classLevels, faceStats, levelerBands, numberToRoman, pairFaces, planeswalkerAbilities, prototypeParts, romanToNumber, sagaAbilityHeights, sagaChapters } from '../src/shared/reconstruction/layouts.ts';
import type { FaceText } from '../src/shared/reconstruction/layouts.ts';
import { setSymbolPath } from '../src/shared/reconstruction/set-symbol.ts';

test('planeswalker cost abilities are split with normalized minus signs', () => {
  const jace = '+2: Each player draws a card.\n−1: Target player draws a card.\n−10: Target player mills twenty cards.';
  assert.deepEqual(planeswalkerAbilities(jace), {
    abilities: [
      { cost: '+2', text: 'Each player draws a card.' },
      { cost: '-1', text: 'Target player draws a card.' },
      { cost: '-10', text: 'Target player mills twenty cards.' },
    ],
  });
});

test('planeswalker static text, bracket, X and 0 costs, and bullet continuation', () => {
  const pw = 'Creatures you control get +1/+0.\n[+1]: Create a 1/1 white Soldier token.\n-X: Target creature gets -X/-X until end of turn.\n0: Draw a card.\n−3: Choose one —\n• Destroy target creature.\n• Exile target creature.';
  assert.deepEqual(planeswalkerAbilities(pw), {
    static: 'Creatures you control get +1/+0.',
    abilities: [
      { cost: '+1', text: 'Create a 1/1 white Soldier token.' },
      { cost: '-X', text: 'Target creature gets -X/-X until end of turn.' },
      { cost: '0', text: 'Draw a card.' },
      { cost: '-3', text: 'Choose one —\n• Destroy target creature.\n• Exile target creature.' },
    ],
  });
});

test('saga reminder and chapters, including a shared chapter line', () => {
  const eldest = '(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Each opponent discards a card.\nII — Put target creature card from a graveyard onto the battlefield under your control.\nIII — Return target creature card from your graveyard to your hand.';
  const result = sagaChapters(eldest);
  assert.equal(result.reminder, '(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)');
  assert.deepEqual(result.chapters.map((c) => c.numbers), [[1], [2], [3]]);
  assert.equal(result.chapters[0].text, 'Each opponent discards a card.');

  const shared = sagaChapters('I, II — Target creature gets +1/+1 until end of turn.\nIII — Draw a card.');
  assert.equal(shared.reminder, '');
  assert.deepEqual(shared.chapters, [
    { numbers: [1, 2], text: 'Target creature gets +1/+1 until end of turn.' },
    { numbers: [3], text: 'Draw a card.' },
  ]);
});

test('class levels: level 1 first, then cost-prefixed levels', () => {
  const druid = '(Gain the next level as a sorcery to add its ability.)\nWhen Druid Class enters the battlefield, you gain 4 life.\n{1}{G}: Level 2\nYou may play an additional land on each of your turns.\n{3}{G}: Level 3\nWhen this Class becomes level 3, target land you control becomes a creature with haste and "This creature\'s power and toughness are each equal to the number of lands you control." It\'s still a land.';
  const result = classLevels(druid);
  assert.equal(result.reminder, '(Gain the next level as a sorcery to add its ability.)');
  assert.deepEqual(result.levels.map((l) => [l.level, l.cost]), [[1, ''], [2, '{1}{G}'], [3, '{3}{G}']]);
  assert.equal(result.levels[0].text, 'When Druid Class enters the battlefield, you gain 4 life.');
  assert.equal(result.levels[1].text, 'You may play an additional land on each of your turns.');
});

test('leveler bands read the header, base stats, ranges, and band text', () => {
  const kargan = 'Level up {R}\nLEVEL 4-7\n4/4\nFlying\nLEVEL 8+\n8/8\nFlying, trample\n{R}: Kargan Dragonlord gets +1/+0 until end of turn.';
  assert.deepEqual(levelerBands(kargan, '2', '2'), {
    header: 'Level up {R}',
    basePT: '2/2',
    bands: [
      { range: '4-7', pt: '4/4', text: 'Flying' },
      { range: '8+', pt: '8/8', text: 'Flying, trample\n{R}: Kargan Dragonlord gets +1/+0 until end of turn.' },
    ],
  });
});

test('faces pair up for split cards and fall back for single faces', () => {
  const fire: FaceText = { name: 'Fire', mana: '{1}{R}', type: 'Instant', rules: 'Fire deals 2 damage divided as you choose among one or two targets.', flavor: '', power: '', toughness: '' };
  const ice: FaceText = { name: 'Ice', mana: '{1}{U}', type: 'Instant', rules: 'Tap target permanent.\nDraw a card.', flavor: '', power: '', toughness: '' };
  const fallback: FaceText = { name: 'Fallback', mana: '', type: '', rules: '', flavor: '', power: '', toughness: '' };
  assert.deepEqual(pairFaces([fire, ice], fallback), { first: fire, second: ice });
  assert.deepEqual(pairFaces(undefined, fallback), { first: fallback });
  assert.equal(faceStats({ power: '2', toughness: '3' }), '2/3');
  assert.equal(faceStats({ power: '', toughness: '3' }), '');
});

test('prototype cost, stats, reminder and remaining rules are split out', () => {
  const proto = 'Prototype {2}{R} — 3/2 (You may cast this spell for its prototype cost. It keeps its abilities and types.)\nTrample';
  assert.deepEqual(prototypeParts(proto), {
    cost: '{2}{R}',
    pt: '3/2',
    reminder: '(You may cast this spell for its prototype cost. It keeps its abilities and types.)',
    rules: 'Trample',
  });
  assert.deepEqual(prototypeParts('Flying'), { cost: '', pt: '', reminder: '', rules: 'Flying' });
});

test('saga ability heights fill the available space and weight by word count', () => {
  const heights = sagaAbilityHeights(['a b c', 'd'], 0.5);
  const total = heights.reduce((sum, h) => sum + h, 0);
  assert.ok(Math.abs(total - 0.5) < 1e-9);
  assert.ok(heights[0] > heights[1]);
  assert.deepEqual(sagaAbilityHeights([], 0.5), []);
});

test('roman numerals convert both ways', () => {
  assert.equal(romanToNumber('IV'), 4);
  assert.equal(romanToNumber('XIX'), 19);
  assert.equal(romanToNumber('bogus'), 0);
  assert.equal(numberToRoman(24), 'XXIV');
  for (let n = 1; n <= 30; n++) assert.equal(romanToNumber(numberToRoman(n)), n);
});

test('set symbol paths use the lowercase set code and rarity letter', () => {
  assert.equal(setSymbolPath('NEO', 'rare'), 'img/setSymbols/official/neo-r.svg');
  assert.equal(setSymbolPath('dom', 'm'), 'img/setSymbols/official/dom-m.svg');
  assert.equal(setSymbolPath('LEA', 'unknownthing'), 'img/setSymbols/official/lea-c.svg');
  assert.equal(setSymbolPath('!!', 'rare'), '');
});

test('face sections parse back into two halves and fall back on malformed text', async () => {
  const { parseFaceSections } = await import('../src/shared/reconstruction/face-sections.ts');
  const base: FaceText[] = [
    { name: 'Fire', mana: '{1}{R}', type: 'Instant', rules: 'old', flavor: 'f1', power: '', toughness: '' },
    { name: 'Ice', mana: '{1}{U}', type: 'Instant', rules: 'old', flavor: 'f2', power: '2', toughness: '3' }
  ];
  const text = 'Fire · {1}{R}\nInstant\nFire deals 2 damage divided as you choose.\nSecond line.\n\nIce · {1}{U}\nInstant\nTap target permanent.';
  assert.deepEqual(parseFaceSections(text, base), [
    { ...base[0], rules: 'Fire deals 2 damage divided as you choose.\nSecond line.' },
    { ...base[1], rules: 'Tap target permanent.' }
  ]);
  assert.equal(parseFaceSections('Fire · {1}{R}\nInstant\nx\n\nIce\nInstant\ny', base)?.[1].mana, '');
  assert.equal(parseFaceSections('Mixed text only', base), undefined);
  assert.equal(parseFaceSections(text + '\n\nThird\nType', base), undefined);
});
