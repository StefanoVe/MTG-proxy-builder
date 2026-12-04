import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRulesText, parseCardText } from '../src/shared/reconstruction/text-parse.ts';

const t = (text: string, italic = false, bold = false, color?: string) =>
  color === undefined ? { kind: 'text', text, italic, bold } : { kind: 'text', text, italic, bold, color };

test('reminder text in parentheses becomes italic', () => {
  assert.deepEqual(parseCardText('Flying (It flies.) Go.'),
    [t('Flying '), t('(It flies.)', true), t(' Go.')]);
  assert.deepEqual(parseCardText('Flying (It flies.)', { autoReminderItalic: false }), [t('Flying (It flies.)')]);
});

test('flavor adds a bar and italic, and swallows breaks before it', () => {
  assert.deepEqual(parseCardText(buildRulesText('Draw a card.', 'A quote.')),
    [t('Draw a card.'), { kind: 'flavorBar' }, t('A quote.', true)]);
  assert.deepEqual(parseCardText('{flavor}Only flavor'), [t('Only flavor', true)]);
  assert.deepEqual(parseCardText('Rules (reminder)\n{flavor}(not reminder)'),
    [t('Rules '), t('(reminder)', true), { kind: 'flavorBar' }, t('(not reminder)', true)]);
});

test('buildRulesText', () => {
  assert.equal(buildRulesText('A', ''), 'A');
  assert.equal(buildRulesText('A', '  '), 'A');
  assert.equal(buildRulesText('A', 'B'), 'A\n{flavor}B');
  assert.equal(buildRulesText('', 'B'), '{flavor}B');
});

test('line breaks', () => {
  assert.deepEqual(parseCardText('a{lns}b\nc{linenospace}d'),
    [t('a'), { kind: 'softNewline' }, t('b'), { kind: 'newline' }, t('c'), { kind: 'softNewline' }, t('d')]);
  assert.deepEqual(parseCardText('a//b'), [t('a'), { kind: 'softNewline' }, t('b')]);
});

test('mana and other symbols inline, hybrids canonical', () => {
  assert.deepEqual(parseCardText('{T}, pay {2}{W}: x'), [
    { kind: 'symbol', symbol: 'T' }, t(', pay '), { kind: 'symbol', symbol: '2' },
    { kind: 'symbol', symbol: 'W' }, t(': x')
  ]);
  const hybrid = parseCardText('{U/2}{2/U}');
  assert.equal(hybrid.length, 2);
  assert.deepEqual(hybrid[0], hybrid[1]);
  assert.equal(hybrid[0].kind, 'symbol');
});

test('bullets', () => {
  assert.deepEqual(parseCardText('• One\n{bullet} Two'),
    [{ kind: 'bullet' }, t(' One'), { kind: 'newline' }, { kind: 'bullet' }, t(' Two')]);
});

test('bold, italic and color codes', () => {
  assert.deepEqual(parseCardText('{b}x{/b}{i}y{/i}{fontcolor#f00}z'),
    [t('x', false, true), t('y', true), t('z', false, false, '#f00')]);
  assert.deepEqual(parseCardText('{B}'), [{ kind: 'symbol', symbol: 'B' }]);
});

test('unknown codes stay literal', () => {
  assert.deepEqual(parseCardText('a {foo} b {cardname}'), [t('a {foo} b {cardname}')]);
});
