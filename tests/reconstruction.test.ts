import assert from 'node:assert/strict';
import test from 'node:test';
import catalogJson from '../src/shared/reconstruction/packs.json' with { type: 'json' };
import { fixCcBytes } from '../src/shared/reconstruction/cc-bytes.ts';
import { fullArtBasicPackNames } from '../src/shared/reconstruction/pack-table.ts';
import { artPlacement, choosePack, frameColors, normalizeTextBox, selectRecipe } from '../src/shared/reconstruction/select.ts';
import type { PackCatalog, PrintingMeta, Recipe, RecipeInput } from '../src/shared/reconstruction/types.ts';

const catalog = catalogJson as unknown as PackCatalog;
const files = new Set(catalog.files);

function printing(extra: Partial<PrintingMeta> = {}): PrintingMeta {
  return {
    frame: '2015', frameEffects: [], borderColor: 'black', fullArt: false, layout: 'normal', rarity: 'common',
    setCode: 'tst', lang: 'en', collectorNumber: '1', faces: [], ...extra,
  };
}

function card(extra: Partial<RecipeInput> = {}, meta: Partial<PrintingMeta> | null = {}): RecipeInput {
  return {
    printing: meta === null ? undefined : printing(meta),
    back: false, name: 'Test Card', mana: '{1}{W}', type: 'Creature - Human', rules: 'Vigilance',
    flavor: '', power: '2', toughness: '2', loyalty: '', defense: '', artist: 'Artist', colors: ['W'], ...extra,
  };
}

const names = (recipe: Recipe) => recipe.layers.map((layer) => layer.file.split('/').slice(-2).join('/'));
const hasLayer = (recipe: Recipe, part: string) => recipe.layers.some((layer) => layer.file.includes(part));

function check(recipe: Recipe, keys: string[] = ['title', 'type', 'rules']) {
  assert.ok(recipe.layers.length > 0, 'has layers');
  for (const layer of recipe.layers) {
    assert.ok(files.has(layer.file), `layer file exists: ${layer.file}`);
    for (const mask of layer.masks ?? []) assert.ok(files.has(mask), `mask exists: ${mask}`);
  }
  for (const key of keys) {
    const box = recipe.text[key];
    assert.ok(box, `text box ${key}`);
    for (const value of [box.x, box.y, box.w, box.h, box.size]) assert.ok(value >= 0 && value <= 1, `${key} fraction ${value}`);
    assert.equal(box.centerVertically, !box.vertical);
  }
  assert.ok(recipe.fonts.length > 0);
}

test('frameColors resolves mana, hybrid, lands and fallbacks', () => {
  assert.deepEqual(frameColors(card()), ['W']);
  assert.deepEqual(frameColors(card({ mana: '{U}{R}' })), ['U', 'R']);
  assert.deepEqual(frameColors(card({ mana: '{W/U}' })), ['W', 'U']);
  assert.deepEqual(frameColors(card({ mana: '', colors: ['B'] })), ['B']);
  assert.deepEqual(frameColors(card({ mana: '{4}', colors: [] })), []);
  assert.deepEqual(frameColors(card({ type: 'Land', mana: '', rules: '{T}: Add {G}.' })), ['G']);
  assert.deepEqual(frameColors(card({ type: 'Land - Island Swamp', mana: '', rules: '({T}: Add {U} or {B}.)' })), ['U', 'B']);
  assert.deepEqual(frameColors(card({ type: 'Land', mana: '', rules: '{T}: Add {C}.' })), []);
  assert.equal(frameColors(card({ type: 'Land', mana: '', rules: '{T}: Add one mana of any color.' })).length, 5);
});

test('normalizeTextBox converts options to fractions', () => {
  const box = normalizeTextBox({ x: 0.1, y: 0.2, width: 0.5, height: 0.05, size: 0.04, font: 'belerenb', shadowX: 0.001, shadowY: 0.002, outlineWidth: 0.003 }, [2010, 2814]);
  assert.equal(box.font, 'belerenb');
  assert.deepEqual(box.shadow, { x: 0.001, y: 0.002, color: 'black' });
  assert.equal(box.outline?.width, 0.003);
  assert.equal(box.centerVertically, true);
  const mana = normalizeTextBox({ x: 0, y: 0.06, width: 0.9, height: 0.03, size: 0.04, manaCost: true, manaSpacing: 0.001, align: 'right' }, [2010, 2814]);
  assert.ok(mana.manaCost && Math.abs(mana.manaCost.diameter - 0.04 * 0.78) < 1e-9);
  assert.equal(mana.align, 'right');
  const pixels = normalizeTextBox({ x: 201, y: 281.4, width: 1005, height: 140.7, size: 56.28, noVerticalCenter: true }, [2010, 2814]);
  assert.ok(Math.abs(pixels.x - 0.1) < 1e-9 && Math.abs(pixels.y - 0.1) < 1e-9 && Math.abs(pixels.size - 0.02) < 1e-9);
  assert.equal(pixels.centerVertically, false);
});

test('normalizeTextBox reads vertical titles and centers them at the top', () => {
  const box = normalizeTextBox({ x: 0.12, y: 0.1048, width: 0.1734, height: 0.2381, size: 0.1191, font: 'japanese-title', vertical: true }, [2010, 2814]);
  assert.equal(box.vertical, true);
  assert.equal(box.centerVertically, false);
});

test('fixCcBytes restores the hash in SVG colors and leaves other files alone', () => {
  const svg = new TextEncoder().encode('<path style="fill:%23007b46;"/><path style="fill:%23fff;"/>');
  assert.equal(new TextDecoder().decode(fixCcBytes('img/frames/neo/basics/g.svg', svg)), '<path style="fill:#007b46;"/><path style="fill:#fff;"/>');
  const png = new Uint8Array([1, 2, 3]);
  assert.equal(fixCcBytes('img/frames/8th/w.png', png), png);
});

test('mono white creature on the 2015 frame', () => {
  const recipe = selectRecipe(card(), catalog);
  assert.equal(recipe.pack, 'M15RegularNew');
  assert.equal(recipe.landscape, false);
  assert.equal(recipe.layout, 'normal');
  assert.equal(recipe.bottomInfo, 'm15');
  check(recipe, ['title', 'type', 'rules', 'pt', 'mana']);
  assert.ok(recipe.layers.some((layer) => layer.file === 'img/frames/m15/new/w.png'));
  assert.ok(hasLayer(recipe, 'm15PTW.png'));
  assert.ok(recipe.layers.every((layer) => !layer.rightHalf));
  assert.ok(recipe.setSymbol && recipe.art.w > 0.5);
  assert.ok(recipe.fonts.includes('belerenb') && recipe.fonts.includes('mplantini'));
  assert.ok(recipe.text.mana.manaCost);
  assert.equal(recipe.layers[0].masks?.[0], 'img/frames/m15/new/border.png');
});

test('gold card keeps both colors and the right half', () => {
  const recipe = selectRecipe(card({ mana: '{U}{R}', colors: ['U', 'R'] }), catalog);
  check(recipe);
  assert.ok(recipe.layers.some((layer) => layer.file.endsWith('new/u.png') && !layer.rightHalf));
  assert.ok(recipe.layers.some((layer) => layer.file.endsWith('new/r.png') && layer.rightHalf));
  assert.ok(recipe.layers.some((layer) => layer.file.endsWith('new/m.png')), 'multicolored frame for the title bar');
  assert.ok(hasLayer(recipe, 'm15PTM.png'));
});

test('hybrid card splits the frame between its colors', () => {
  const recipe = selectRecipe(card({ mana: '{W/U}{W/U}', colors: ['W', 'U'] }), catalog);
  check(recipe);
  assert.ok(recipe.layers.some((layer) => layer.file.endsWith('new/w.png') && layer.masks?.[0].endsWith('frame.png')));
  assert.ok(recipe.layers.some((layer) => layer.file.endsWith('new/u.png') && layer.rightHalf && layer.masks?.[0].endsWith('frame.png')));
  assert.ok(recipe.layers.some((layer) => layer.file.endsWith('new/l.png') && layer.masks?.[0].endsWith('title.png')), 'hybrid title bar is the land color');
});

test('land takes its color from the mana ability', () => {
  const recipe = selectRecipe(card({ type: 'Land', mana: '', rules: '{T}: Add {G}.', power: '', toughness: '', colors: [] }), catalog);
  check(recipe);
  assert.ok(recipe.layers.some((layer) => layer.file.endsWith('new/lg.png')));
  assert.ok(recipe.layers.some((layer) => layer.file.endsWith('new/l.png') && layer.masks?.[0].endsWith('frame.png')));
  assert.ok(!hasLayer(recipe, 'm15PT'));
});

test('colorless artifact and Eldrazi', () => {
  const artifact = selectRecipe(card({ type: 'Artifact', mana: '{3}', colors: [], power: '', toughness: '' }), catalog);
  check(artifact);
  assert.ok(artifact.layers.some((layer) => layer.file.endsWith('new/a.png')));
  const devoid = selectRecipe(card({ type: 'Creature - Eldrazi', mana: '{3}{U}', colors: [] }, { frameEffects: ['devoid'] }), catalog);
  assert.equal(devoid.pack, 'M15RegularNew');
  check(devoid);
  assert.ok(hasLayer(devoid, 'devoid/m15DevoidFrameU.png'));
  assert.ok(hasLayer(devoid, 'm15DevoidPT.png'));
});

test('legendary creatures get crowns, nyx adds the inner crown', () => {
  const plain = selectRecipe(card({ type: 'Legendary Creature - Human', mana: '{1}{W}' }, { frameEffects: ['legendary'] }), catalog);
  check(plain);
  assert.ok(hasLayer(plain, 'crowns/new/w.png'));
  assert.ok(plain.layers.at(-1)!.file.includes('crowns/new/w.png'));
  assert.ok(!hasLayer(plain, 'innerCrowns'));
  const nyx = selectRecipe(card({ type: 'Legendary Enchantment Creature - God', mana: '{1}{W}' }, { frameEffects: ['legendary', 'nyxtouched'] }), catalog);
  check(nyx);
  assert.ok(hasLayer(nyx, 'new/nyx/w.png'));
  assert.ok(hasLayer(nyx, 'innerCrowns/new/nyx/w.png'));
  const twoColors = selectRecipe(card({ type: 'Legendary Creature - Elf', mana: '{G}{W}', colors: ['G', 'W'] }, { frameEffects: ['legendary'] }), catalog);
  assert.ok(twoColors.layers.some((layer) => layer.file.includes('crowns/new/g.png') && !layer.rightHalf));
  assert.ok(twoColors.layers.some((layer) => layer.file.includes('crowns/new/w.png') && layer.rightHalf));
});

test('nyxtouched enchantment creature and snow', () => {
  const nyx = selectRecipe(card({ type: 'Enchantment Creature - Nymph', mana: '{1}{U}', colors: ['U'] }, { frameEffects: ['nyxtouched'] }), catalog);
  assert.equal(nyx.pack, 'M15RegularNew');
  check(nyx);
  assert.ok(hasLayer(nyx, 'new/nyx/u.png'));
  const snow = selectRecipe(card({ type: 'Snow Creature - Elemental', mana: '{1}{G}', colors: ['G'] }, { frameEffects: ['snow'] }), catalog);
  check(snow);
  assert.ok(hasLayer(snow, 'new/snow/g.png'));
});

test('frame years map to the old, 7th, 8th and future packs', () => {
  const old = selectRecipe(card({}, { frame: '1993' }), catalog);
  assert.equal(old.pack, 'ABU');
  assert.equal(old.bottomInfo, 'old');
  check(old);
  assert.ok(hasLayer(old, 'old/abu/w.png'));
  const gold = selectRecipe(card({ mana: '{U}{R}', colors: ['U', 'R'] }, { frame: '1993' }), catalog);
  check(gold);
  assert.ok(hasLayer(gold, 'multi') || gold.layers.length === 1, 'gold uses the Legends frame');

  const seventh = selectRecipe(card({}, { frame: '1997' }), catalog);
  assert.equal(seventh.pack, 'Seventh');
  assert.equal(seventh.bottomInfo, 'seventh');
  check(seventh);
  assert.ok(seventh.layers.some((layer) => layer.file === 'img/frames/seventh/regular/w.png'));
  assert.ok(!seventh.layers.some((layer) => /Power/.test(layer.file)));

  const eighth = selectRecipe(card({}, { frame: '2003' }), catalog);
  assert.equal(eighth.pack, '8th');
  assert.equal(eighth.bottomInfo, 'eighth');
  check(eighth);
  assert.ok(hasLayer(eighth, '8th/w.png') && hasLayer(eighth, '8th/pt/w.png'));

  const future = selectRecipe(card({}, { frame: 'future' }), catalog);
  assert.equal(future.pack, 'FutureRegular');
  check(future);
  assert.ok(hasLayer(future, 'futureFrameW.png'));
  assert.equal(future.text.mana.manaCost?.placement?.x.length, 6);
  assert.equal(future.text.mana.manaCost?.symbolPrefix, 'img/manaSymbols/future/f');
});

test('cards without a printing use the family', () => {
  assert.equal(choosePack(card({ family: 'modern' }, null), catalog), 'M15RegularNew');
  assert.equal(choosePack(card({ family: 'classic' }, null), catalog), 'Seventh');
  assert.equal(choosePack(card({}, null), catalog), 'M15RegularNew');
  const classic = selectRecipe(card({ family: 'classic', type: 'Land', mana: '', rules: '{T}: Add {R}.', power: '', toughness: '' }, null), catalog);
  check(classic);
  assert.ok(hasLayer(classic, 'seventh/regular/rl.png'));
});

test('white and silver borders are replaced', () => {
  const white = selectRecipe(card({}, { borderColor: 'white' }), catalog);
  check(white);
  assert.ok(white.layers.at(-1)!.file.endsWith('white.png'));
  const silver = selectRecipe(card({}, { frame: '1997', borderColor: 'silver' }), catalog);
  check(silver);
  assert.ok(silver.layers.at(-1)!.file.toLowerCase().includes('silver'));
});

test('split, aftermath and flip', () => {
  const split = selectRecipe(card({ mana: '{R}', colors: ['R'], type: 'Instant', power: '', toughness: '' },
    { layout: 'split', faces: [{ typeLine: 'Instant', colors: ['R'] }, { typeLine: 'Instant', colors: ['U'] }] }), catalog);
  assert.equal(split.pack, 'Split');
  assert.equal(split.layout, 'split');
  check(split, ['title', 'type', 'rules', 'title2', 'rules2']);
  assert.ok(split.layers.some((layer) => layer.file.endsWith('split/r.png') && layer.masks?.[0].includes('bottom')));
  assert.ok(split.layers.some((layer) => layer.file.endsWith('split/u.png') && layer.masks?.[0].includes('top')));
  const noColors = selectRecipe({ ...card({ mana: '{1}{R} // {1}{U}', colors: ['R', 'U'], type: 'Instant', power: '', toughness: '' },
    { layout: 'split', faces: [{ typeLine: 'Instant' }, { typeLine: 'Instant' }] }), faceMana: ['{1}{R}', '{1}{U}'] }, catalog);
  assert.ok(noColors.layers.some((layer) => layer.file.endsWith('split/r.png') && layer.masks?.[0].includes('bottom')));
  assert.ok(noColors.layers.some((layer) => layer.file.endsWith('split/u.png') && layer.masks?.[0].includes('top')));
  const aftermath = selectRecipe(card({ type: 'Sorcery', rules: 'Aftermath', power: '', toughness: '' }, { layout: 'split' }), catalog);
  assert.equal(aftermath.pack, 'Aftermath');
  assert.equal(aftermath.layout, 'aftermath');
  check(aftermath);
  const twoColors = selectRecipe(card({ mana: '{R} // {U}', colors: ['R', 'U'], type: 'Sorcery', rules: 'Aftermath', power: '', toughness: '' },
    { layout: 'aftermath', faces: [{ typeLine: 'Sorcery', colors: ['R'] }, { typeLine: 'Sorcery - Aftermath', colors: ['U'] }] }), catalog);
  assert.ok(twoColors.layers.some((layer) => layer.file.includes('/r.') && layer.masks?.[0].includes('top')));
  assert.ok(twoColors.layers.some((layer) => layer.file.includes('/u.') && layer.masks?.[0].includes('bottom')));
  const flip = selectRecipe(card({}, { layout: 'flip' }), catalog);
  assert.equal(flip.pack, 'Flip');
  assert.equal(flip.layout, 'flip');
  check(flip, ['title', 'type', 'rules', 'title2', 'rules2']);
});

test('transform front and back, modal and adventure', () => {
  const front = selectRecipe(card({}, { layout: 'transform', frameEffects: ['sunmoondfc'] }), catalog);
  assert.equal(front.pack, 'M15TransformFront');
  check(front);
  assert.ok(hasLayer(front, 'transform/icons/sun.svg'));
  const back = selectRecipe(card({ back: true, mana: '', colors: ['W'] }, { layout: 'transform', frameEffects: ['sunmoondfc'], side: 1 }), catalog);
  assert.ok(back.pack.startsWith('M15TransformBack'));
  check(back);
  assert.ok(hasLayer(back, 'transform/icons/moon.svg'));

  const modal = selectRecipe(card({}, { layout: 'modal_dfc' }), catalog);
  assert.equal(modal.pack, 'ModalRegular');
  check(modal);
  assert.ok(hasLayer(modal, 'modal/regular/w.png'));
  const modalBack = selectRecipe(card({ back: true, type: 'Land', mana: '', rules: '{T}: Add {W}.', power: '', toughness: '' }, { layout: 'modal_dfc' }), catalog);
  check(modalBack);

  const adventure = selectRecipe(card({}, { layout: 'adventure', faces: [{ typeLine: 'Creature', colors: ['W'] }, { typeLine: 'Instant - Adventure', colors: ['U'] }] }), catalog);
  assert.equal(adventure.pack, 'Adventure');
  assert.equal(adventure.layout, 'adventure');
  check(adventure, ['title', 'type', 'rules', 'title2', 'rules2']);
  assert.ok(adventure.layers.some((layer) => layer.file.endsWith('regular/u.png') && layer.masks?.[0].toLowerCase().includes('left')));
});

test('saga, class and case', () => {
  const saga = selectRecipe(card({ type: 'Enchantment - Saga', mana: '{2}{B}', colors: ['B'], power: '', toughness: '',
    rules: 'I - Draw a card.\nII - Draw a card.\nIII - Draw a card.' }, { layout: 'saga' }), catalog);
  assert.equal(saga.pack, 'SagaRegular');
  assert.equal(saga.layout, 'saga');
  check(saga, ['title', 'type', 'ability0', 'ability1', 'ability2']);
  assert.ok(hasLayer(saga, 'sagaFrameB.png'));
  const cls = selectRecipe(card({ type: 'Enchantment - Class', mana: '{1}{G}', colors: ['G'], power: '', toughness: '' }, { layout: 'class' }), catalog);
  assert.equal(cls.pack, 'Class');
  assert.equal(cls.layout, 'class');
  check(cls, ['title', 'type', 'level0c', 'level1a']);
  const kase = selectRecipe(card({ type: 'Enchantment - Case', mana: '{1}{U}', colors: ['U'], power: '', toughness: '' }, { layout: 'case' }), catalog);
  assert.equal(kase.pack, 'Case');
  check(kase, ['title', 'type', 'case']);
});

test('planeswalker frame depends on the ability count', () => {
  const three = selectRecipe(card({ type: 'Planeswalker - Jace', mana: '{2}{U}{U}', colors: ['U'], power: '', toughness: '', loyalty: '4',
    rules: '+1: Draw a card.\n-2: Return a creature.\n-8: Win the game.' }, { layout: 'normal' }), catalog);
  assert.equal(three.pack, 'PlaneswalkerRegular');
  assert.equal(three.layout, 'planeswalker');
  check(three, ['title', 'type', 'ability0', 'ability1', 'ability2', 'loyalty']);
  assert.ok(hasLayer(three, 'planeswalkerFrameU.png'));
  assert.ok(three.layers.some((layer) => layer.masks?.[0].includes('maskLoyalty')));
  const four = selectRecipe(card({ type: 'Planeswalker - Jace', mana: '{2}{U}{U}', colors: ['U'], power: '', toughness: '', loyalty: '4',
    rules: '+1: Draw a card.\n+1: Scry 2.\n-2: Return a creature.\n-8: Win the game.' }, { layout: 'normal' }), catalog);
  assert.equal(four.pack, 'PlaneswalkerTall');
  check(four, ['title', 'type', 'ability0', 'ability3', 'loyalty']);
  assert.ok(hasLayer(four, 'planeswalkerTallU.png'));
});

test('battle is landscape', () => {
  const recipe = selectRecipe(card({ type: 'Battle - Siege', mana: '{3}{R}', colors: ['R'], power: '', toughness: '', defense: '5' }, { layout: 'battle' }), catalog);
  assert.equal(recipe.pack, 'Battle');
  assert.equal(recipe.layout, 'battle');
  assert.equal(recipe.landscape, true);
  assert.ok(recipe.width > recipe.height);
  check(recipe, ['title', 'type', 'rules', 'defense']);
  assert.ok(recipe.layers.some((layer) => layer.file.endsWith('battle/r.png') && layer.masks?.[0].includes('Defense')));
});

test('token, emblem, planar and special creature layouts', () => {
  const token = selectRecipe(card({ type: 'Token Creature - Goblin', mana: '', colors: ['R'], rules: '' }, { layout: 'token' }), catalog);
  assert.equal(token.pack, 'TokenRegular-1');
  assert.equal(token.layout, 'token');
  check(token);
  assert.ok(hasLayer(token, 'tokenFrameRRegular.png'));
  const emblem = selectRecipe(card({ type: 'Emblem', mana: '', colors: [], power: '', toughness: '' }, { layout: 'emblem' }), catalog);
  assert.equal(emblem.pack, 'Emblem');
  check(emblem);
  const plane = selectRecipe(card({ type: 'Plane - Dominaria', mana: '', colors: [], power: '', toughness: '', rules: 'Something happens.' }, { layout: 'planar' }), catalog);
  assert.equal(plane.pack, 'Planechase');
  assert.equal(plane.landscape, true);
  check(plane, ['title', 'type', 'rules']);
  const leveler = selectRecipe(card({ rules: 'Level up {1}' }, { layout: 'leveler' }), catalog);
  assert.equal(leveler.pack, 'Leveler');
  check(leveler, ['title', 'type']);
  const mutate = selectRecipe(card({ rules: 'Mutate {2}{G}\nFlying' }, { layout: 'normal' }), catalog);
  assert.equal(mutate.pack, 'M15Mutate');
  check(mutate, ['title', 'type']);
});

test('extended art, borderless, etched and full art lands pick their packs', () => {
  assert.equal(choosePack(card({}, { frameEffects: ['extendedart'] }), catalog), 'M15ExtendedArtNew');
  assert.equal(choosePack(card({}, { borderColor: 'borderless', frameEffects: ['showcase'] }), catalog), 'Borderless');
  assert.equal(choosePack(card({}, { frameEffects: ['etched'] }), catalog), 'Etched');
  const land = card({ type: 'Basic Land - Forest', mana: '', power: '', toughness: '', colors: [], rules: '({T}: Add {G}.)' }, { fullArt: true });
  const recipe = selectRecipe(land, catalog);
  assert.equal(recipe.pack, 'TextlessBasics2022');
  check(recipe, ['title', 'type']);
  const symbol = catalog.packs['TextlessBasics2022'].frames.find((frame) => frame.name === 'Green Mana Symbol');
  assert.ok(symbol && recipe.layers.some((layer) => layer.file === symbol.src), 'green mana symbol layer');
});

test('full-art basics use the 2022 fallback pack on the 2003 frame too', () => {
  const recipe = selectRecipe(card({ type: 'Basic Land - Island', mana: '', power: '', toughness: '', colors: [], rules: '({T}: Add {U}.)' },
    { frame: '2003', fullArt: true }), catalog);
  assert.equal(recipe.pack, 'TextlessBasics2022');
  check(recipe, ['title', 'type']);
});

/** Full-art basic land recipe for a set code, optionally with extra printing fields. */
function fullArtBasic(type: string, meta: Partial<PrintingMeta>): Recipe {
  const letters: Record<string, string> = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };
  const letter = letters[/Plains|Island|Swamp|Mountain|Forest/.exec(type)?.[0] ?? 'Forest'];
  return selectRecipe(card({ type, mana: '', power: '', toughness: '', colors: [], rules: `({T}: Add {${letter}}.)` }, { fullArt: true, ...meta }), catalog);
}

const setBasicRows: Array<[string, string]> = [
  ['zen', 'ZendikarBasic-1'], ['thb', 'TextlessBasics'], ['snc', 'TextlessBasicsSNC'], ['neo', 'NeoBasics'],
  ['eoe', 'EOEBasics'], ['unf', 'Unfinity'], ['ust', 'Unstable'], ['unh', 'Unhinged'],
];
for (const [setCode, pack] of setBasicRows) {
  test(`full-art basic of set ${setCode} uses the ${pack} pack`, () => {
    const recipe = fullArtBasic('Basic Land - Forest', { setCode, frame: '2015' });
    assert.equal(recipe.pack, pack);
    // Some set packs (Neo, Edge of Eternities, Unfinity, Unstable, Unhinged) have no type box.
    check(recipe, catalog.packs[pack].version?.text?.type ? ['title', 'type'] : ['title']);
    if (pack === 'Unfinity') assert.equal(recipe.text.title?.align, 'center');
  });
}

test('full-art basic of set dmu uses the TextlessBasics pack', () => {
  const recipe = fullArtBasic('Basic Land - Forest', { setCode: 'dmu', frame: '2015' });
  assert.equal(recipe.pack, 'TextlessBasics');
  check(recipe, ['title', 'type']);
});

test('full-art basic with Universes Beyond promo type uses TextlessBasics2022UB', () => {
  const recipe = fullArtBasic('Basic Land - Forest', { setCode: 'ltr', frame: '2015', promoTypes: ['universesbeyond'] });
  assert.equal(recipe.pack, 'TextlessBasics2022UB');
  check(recipe, ['title', 'type']);
});

test('snow-covered full-art basic uses the round bottom pack', () => {
  const recipe = fullArtBasic('Basic Snow Land — Forest', { setCode: 'mh3', frame: '2015' });
  assert.equal(recipe.pack, 'FullartBasicRoundBottom');
  check(recipe, ['title', 'type']);
});

test('full-art non-basic lands keep the full-art frame', () => {
  const recipe = selectRecipe(card({ type: 'Land', mana: '', power: '', toughness: '', colors: [], rules: '{T}: Add {G}.' }, { fullArt: true }), catalog);
  assert.equal(recipe.pack, 'FullArtNew');
  check(recipe);
});

test('regular 2015 basics get the big mana symbol watermark', () => {
  const recipe = selectRecipe(card({ type: 'Basic Land - Island', mana: '', power: '', toughness: '', colors: [], rules: '({T}: Add {U}.)' }), catalog);
  check(recipe);
  assert.ok(recipe.layers.some((layer) => layer.file === 'img/frames/m15/basics/u.png'), 'island watermark layer');
});

test('universes beyond promo type selects the UB pack without a security stamp', () => {
  const recipe = selectRecipe(card({ mana: '{G}', colors: ['G'], type: 'Creature - Elf', power: '2', toughness: '2', rules: 'Reach' },
    { promoTypes: ['universesbeyond'] }), catalog);
  assert.equal(recipe.pack, 'UBNew');
  check(recipe);
});

test('every catalog-complete pack the table can return yields a valid recipe', () => {
  const inputs: RecipeInput[] = [
    card(), card({ mana: '{W}{U}{B}', colors: ['W', 'U', 'B'] }), card({ type: 'Artifact - Vehicle' }),
    card({ type: 'Legendary Artifact Creature - Golem', mana: '{5}', colors: [] }, { frameEffects: ['legendary', 'miracle'] }),
  ];
  for (const frame of ['1993', '1997', '2003', '2015', 'future', 'unknown']) {
    for (const input of inputs) {
      const meta = { ...input.printing!, frame };
      check(selectRecipe({ ...input, printing: meta }, catalog));
    }
  }
});

test('no frame family drops layers for any letter', () => {
  const frames: PrintingMeta['frame'][] = ['1993', '1997', '2003', '2015', 'future'];
  const effectSets: string[][] = [[], ['extendedart'], ['etched'], ['nyxtouched'], ['snow'], ['devoid']];
  const borders: PrintingMeta['borderColor'][] = ['black', 'borderless'];
  const fullArts = [false, true];
  const kinds: Array<[string, Partial<RecipeInput>]> = [
    ['white creature', { type: 'Creature - Human', mana: '{1}{W}', colors: ['W'], rules: 'Vigilance', power: '2', toughness: '2' }],
    ['colorless artifact', { type: 'Artifact', mana: '{3}', colors: [], rules: '', power: '', toughness: '' }],
    ['colorless vehicle', { type: 'Artifact - Vehicle', mana: '{2}', colors: [], rules: '', power: '3', toughness: '3' }],
    ['three colors', { type: 'Creature - Wizard', mana: '{W}{U}{B}', colors: ['W', 'U', 'B'], rules: '', power: '2', toughness: '2' }],
    ['two colors', { type: 'Creature - Wizard', mana: '{W}{U}', colors: ['W', 'U'], rules: '', power: '2', toughness: '2' }],
    ['plain land', { type: 'Land', mana: '', colors: [], rules: '{T}: Add {C}.', power: '', toughness: '' }],
    ['basic forest', { type: 'Basic Land - Forest', mana: '', colors: [], rules: '({T}: Add {G}.)', power: '', toughness: '' }],
    ['dual land', { type: 'Land', mana: '', colors: [], rules: '{T}: Add {W} or {U}.', power: '', toughness: '' }],
    ...(['W', 'U', 'B', 'R', 'G'] as const).map((color): [string, Partial<RecipeInput>] => [
      `mono ${color}`, { type: 'Creature - Human', mana: `{1}{${color}}`, colors: [color], rules: '', power: '2', toughness: '2' },
    ]),
  ];
  const failures: string[] = [];
  for (const frame of frames) for (const effects of effectSets) for (const borderColor of borders) for (const fullArt of fullArts) {
    for (const [kind, shape] of kinds) {
      const label = `${frame} / ${effects.join('+') || 'none'} / ${borderColor} / fullArt=${fullArt} / ${kind}`;
      try {
        const recipe = selectRecipe(card(shape, { frame, frameEffects: effects, borderColor, fullArt }), catalog);
        // The Zendikar basic pack has no rules text box.
        check(recipe, fullArtBasicPackNames.includes(recipe.pack) ? ['title', 'type'] : undefined);
        const floor = frame === '1993' || frame === 'future' ? 1 : 3;
        assert.ok(recipe.layers.length >= floor, `at least ${floor} layers, got ${recipe.layers.length}`);
        const base = recipe.layers.some((layer) => {
          const name = layer.file.split('/').pop() ?? '';
          return !/holo|crown/i.test(layer.file) && !/\/pt\//.test(layer.file) && !name.includes('PT');
        });
        assert.ok(base, 'has a base frame layer');
      } catch (error) {
        failures.push(`${label}: ${(error as Error).message.split('\n')[0]}`);
      }
    }
  }
  assert.equal(failures.length, 0, `${failures.length} failing combos:\n${failures.slice(0, 20).join('\n')}`);
});

test('layout packs always resolve to existing frames', () => {
  const layouts: Array<[string, string]> = [
    ['transform', 'Creature - Elf'], ['modal_dfc', 'Creature - Elf'], ['saga', 'Enchantment - Saga'],
    ['class', 'Enchantment - Class'], ['case', 'Enchantment - Case'], ['adventure', 'Creature - Elf'],
    ['split', 'Creature - Elf'], ['aftermath', 'Creature - Elf'], ['planar', 'Plane - Dominaria'],
    ['token', 'Token Creature - Elf'], ['emblem', 'Emblem'], ['battle', 'Battle - Siege'],
    ['leveler', 'Creature - Elf'], ['mutate', 'Creature - Elf'], ['prototype', 'Creature - Elf'], ['flip', 'Creature - Elf'],
  ];
  const mayBeEmpty = new Set(['planar', 'token', 'emblem']);
  const faces = [{ typeLine: 'Creature - Elf', colors: ['G'] }, { typeLine: 'Sorcery', colors: ['R'] }];
  const failures: string[] = [];
  for (const [layout, type] of layouts) for (const back of [false, true]) {
    const label = `${layout} / back=${back}`;
    const recipe = selectRecipe(card({ type, back }, { layout, faces }), catalog);
    if (!mayBeEmpty.has(layout) && recipe.layers.length === 0) failures.push(`${label}: no layers`);
    for (const layer of recipe.layers) {
      if (!files.has(layer.file)) failures.push(`${label}: missing layer ${layer.file}`);
      for (const mask of layer.masks ?? []) if (!files.has(mask)) failures.push(`${label}: missing mask ${mask}`);
    }
  }
  assert.equal(failures.length, 0, `${failures.length} failures:\n${failures.slice(0, 20).join('\n')}`);
});

test('fixed tones pick the matching frame in both families', () => {
  const tones = [
    { tone: 'multi', mana: '{W}{U}{B}', colors: ['W', 'U', 'B'], type: 'Creature - Human', rules: 'Vigilance' },
    { tone: 'artifact', mana: '', colors: [], type: 'Artifact Creature - Human', rules: 'Vigilance' },
    { tone: 'land', mana: '', colors: [], type: 'Land', rules: '' },
  ];
  const expectedLayer: Record<string, (file: string) => boolean> = {
    multi: (file) => file.endsWith('m.png') || /framem/i.test(file),
    artifact: (file) => file.endsWith('a.png') || /framea/i.test(file),
    land: (file) => file.endsWith('l.png') || /framel/i.test(file),
  };
  for (const family of ['modern', 'classic'] as const) for (const { tone, ...shape } of tones) {
    const recipe = selectRecipe({ ...card(shape, null), family }, catalog);
    if (family === 'modern') assert.ok(recipe.pack.startsWith('M15Regular'), `${tone} pack ${recipe.pack}`);
    else assert.equal(recipe.pack, 'Seventh', `${tone} pack`);
    check(recipe);
    assert.ok(recipe.layers.some((layer) => expectedLayer[tone](layer.file)), `${family} ${tone} has its frame layer: ${names(recipe).join(', ')}`);
  }
});

test('universes beyond and holo stamps', () => {
  const ub = selectRecipe(card({ mana: '{G}', colors: ['G'], type: 'Creature - Elf', power: '2', toughness: '2', rules: 'Reach' }, { securityStamp: 'triangle' }), catalog);
  assert.equal(ub.pack, 'UBNew');
  check(ub);
  const ubExtended = selectRecipe(card({ mana: '{G}', colors: ['G'], type: 'Creature - Elf', power: '2', toughness: '2', rules: 'Reach' },
    { securityStamp: 'triangle', frameEffects: ['extendedart'] }), catalog);
  assert.equal(ubExtended.pack, 'UBExtendedArtNew');
  check(ubExtended);
  const oval = selectRecipe(card({ mana: '{G}', colors: ['G'], type: 'Creature - Elf', power: '2', toughness: '2', rules: 'Reach' }, { securityStamp: 'oval' }), catalog);
  assert.ok(hasLayer(oval, 'holoStamps'), 'oval stamp on 2015 card');
  assert.ok(hasLayer(oval, 'img/frames/m15/holoStamps/m15HoloStampG.png'));
  const acorn = selectRecipe(card({ mana: '{G}', colors: ['G'], type: 'Creature - Elf', power: '2', toughness: '2', rules: 'Reach' }, { securityStamp: 'acorn' }), catalog);
  assert.ok(acorn.layers.some((layer) => layer.file.endsWith('acorn.png')), 'acorn stamp layer');
  const plain = selectRecipe(card({ mana: '{G}', colors: ['G'], type: 'Creature - Elf', power: '2', toughness: '2', rules: 'Reach' }), catalog);
  assert.ok(!hasLayer(plain, 'holoStamps') && !hasLayer(plain, '/holo/'), 'no stamp without securityStamp');
  const oldFrame = selectRecipe(card({ mana: '{G}', colors: ['G'], type: 'Creature - Elf', power: '2', toughness: '2', rules: 'Reach' }, { securityStamp: 'oval', frame: '1997' }), catalog);
  assert.ok(!hasLayer(oldFrame, 'holoStamps') && !hasLayer(oldFrame, '/holo/'), 'no stamp on the 1997 frame');
});

test('artPlacement', () => {
  const art = { x: 0.0767, y: 0.1129, w: 0.8476, h: 0.4429 };
  const canvas: [number, number] = [2010, 2814];
  assert.equal(artPlacement(art, canvas, '2015', 1.37), undefined);
  const landscape = artPlacement(art, canvas, '2015', 1.62);
  assert.ok(landscape);
  assert.equal(landscape.x, 0);
  assert.equal(landscape.w, 1);
  assert.equal(landscape.y, 0.113);
  assert.ok(Math.abs(landscape.h - 0.4433) < 0.001, `h ${landscape.h}`);
  const tall2015 = artPlacement(art, canvas, '2015', 0.838);
  assert.ok(tall2015);
  assert.equal(tall2015.x, 0.0767);
  assert.equal(tall2015.w, 0.8476);
  assert.ok(Math.abs(tall2015.h - (0.7179 * 0.8476) / 0.838) < 0.002, `h ${tall2015.h}`);
  const tall2003 = artPlacement(art, canvas, '2003', 0.804);
  assert.ok(tall2003);
  assert.equal(tall2003.x, 0.12);
  assert.equal(tall2003.w, 0.76);
  assert.equal(artPlacement(art, [2814, 2010], '2015', 1.62), undefined);
});

test('an engine preset replaces the look of the printing and keeps layout-driven frames', async () => {
  const { presetApplies } = await import('../src/shared/reconstruction/select.ts');
  const modern = card({}, {});
  assert.equal(choosePack({ ...modern, family: 'retro' }, catalog), 'ABU');
  assert.equal(choosePack({ ...modern, family: '2003' }, catalog), '8th');
  assert.equal(choosePack({ ...modern, family: 'future' }, catalog), 'FutureRegular');
  assert.equal(choosePack({ ...modern, family: 'extendedart' }, catalog), 'M15ExtendedArtNew');
  assert.equal(choosePack({ ...modern, family: 'borderless' }, catalog), 'Borderless');
  assert.equal(choosePack({ ...modern, family: 'etched' }, catalog), 'Etched');
  assert.equal(choosePack({ ...modern, family: 'fullart' }, catalog), 'FullArtNew');
  assert.equal(choosePack({ ...card({}, null), family: 'retro' }, catalog), 'ABU');
  assert.equal(choosePack({ ...card({}, { frame: '1993', borderColor: 'white' }), family: 'borderless' }, catalog), 'Borderless');
  check(selectRecipe({ ...modern, family: 'retro' }, catalog));
  const walker = card({ type: 'Legendary Planeswalker - Jace', loyalty: '3' }, {});
  assert.equal(presetApplies(modern, 'retro', catalog), true);
  assert.equal(presetApplies(walker, 'borderless', catalog), false);
  assert.equal(presetApplies(card({}, { layout: 'split' }), 'etched', catalog), false);
  const transform = card({}, { layout: 'transform' });
  assert.equal(presetApplies(transform, 'etched', catalog), false);
  assert.equal(presetApplies(transform, '2003', catalog), true);
  const leveler = selectRecipe({ ...card({ rules: 'Whenever you level up, draw a card.' }, {}) }, catalog);
  assert.notEqual(leveler.layout, 'leveler');
});

test('classic and modern override the frame of a catalog printing', () => {
  const printed = card({}, { frame: '2015' });
  assert.equal(choosePack({ ...printed, family: 'classic' }, catalog), 'Seventh');
  assert.equal(choosePack({ ...printed, family: 'modern' }, catalog), 'M15RegularNew');
  assert.equal(choosePack({ ...card({}, { frame: '1997' }), family: 'modern' }, catalog), 'M15RegularNew');
  assert.equal(choosePack({ ...card({}, null), family: 'classic' }, catalog), 'Seventh');
  check(selectRecipe({ ...printed, family: 'classic' }, catalog));
});
