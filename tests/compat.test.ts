import test from 'node:test';
import assert from 'node:assert/strict';
import { isReconstructable } from '../src/shared/reconstruction/compat.ts';
import type { CompatInput } from '../src/shared/reconstruction/compat.ts';

const card = (overrides: Partial<CompatInput> = {}): CompatInput => ({
  frame: '2015',
  frameEffects: [],
  borderColor: 'black',
  fullArt: false,
  layout: 'normal',
  rarity: 'rare',
  setCode: 'x',
  lang: 'en',
  collectorNumber: '1',
  faces: [],
  setType: 'commander',
  promoTypes: [],
  typeLine: 'Artifact',
  ...overrides,
});

test('Sol Ring lea 269 is reconstructable', () => {
  assert.equal(isReconstructable(card({ frame: '1993', setType: 'core' })), true);
});

test('Sol Ring 3ed 274 is reconstructable', () => {
  assert.equal(isReconstructable(card({ frame: '1993', borderColor: 'white', setType: 'core' })), true);
});

test('Sol Ring c15 268 is reconstructable', () => {
  assert.equal(isReconstructable(card()), true);
});

test('Sol Ring sld 2132 is reconstructable', () => {
  assert.equal(isReconstructable(card({ setType: 'box' })), true);
});

test('Sol Ring cmr 700 is reconstructable', () => {
  assert.equal(isReconstructable(card({
    frameEffects: ['extendedart'], setType: 'draft_innovation', promoTypes: ['boosterfun'],
  })), true);
});

test('Sol Ring mb2 233 is reconstructable', () => {
  assert.equal(isReconstructable(card({ frame: 'future', setType: 'masters' })), true);
});

test('Sol Ring ptc et208 is reconstructable', () => {
  assert.equal(isReconstructable(card({ frame: '1993', borderColor: 'gold', setType: 'memorabilia' })), true);
});

test('Sol Ring 40k 249 is reconstructable', () => {
  assert.equal(isReconstructable(card({ promoTypes: ['universesbeyond'] })), true);
});

test('Sol Ring sld 1074 is reconstructable', () => {
  assert.equal(isReconstructable(card({ frame: '1997', setType: 'box' })), true);
});

test('Forest trk 311 is reconstructable', () => {
  assert.equal(isReconstructable(card({ fullArt: true, typeLine: 'Basic Land - Forest', setType: 'expansion' })), true);
});

test('Forest fdn 290 is reconstructable', () => {
  assert.equal(isReconstructable(card({ fullArt: true, typeLine: 'Basic Land - Forest', setType: 'core' })), true);
});

test('Sol Ring plst CMD-261 is reconstructable', () => {
  assert.equal(isReconstructable(card({ frame: '2003', setType: 'masters' })), true);
});

test('Sol Ring cmm 703 is not reconstructable', () => {
  assert.equal(isReconstructable(card({
    borderColor: 'borderless', fullArt: true, frameEffects: ['inverted'], setType: 'masters',
  })), false);
});

test('Sol Ring sld 2560 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ borderColor: 'borderless', frameEffects: ['inverted'], setType: 'box' })), false);
});

test('Sol Ring sld 2807 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ borderColor: 'borderless', setType: 'box' })), false);
});

test('Sol Ring slz 114 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ fullArt: true, setType: 'box' })), false);
});

test('Sol Ring mps 24 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ setType: 'masterpiece' })), false);
});

test('Sol Ring acmm 70 is not reconstructable', () => {
  assert.equal(isReconstructable(card({
    layout: 'art_series', borderColor: 'borderless', frameEffects: ['inverted'], setType: 'memorabilia',
  })), false);
});

test('Sol Ring sld 1512 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ layout: 'reversible_card', setType: 'box' })), false);
});

test('Sol Ring tle 316 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ frameEffects: ['showcase'], borderColor: 'borderless', setType: 'eternal' })), false);
});

test('Sol Ring slc 19 is not reconstructable', () => {
  assert.equal(isReconstructable(card({
    borderColor: 'borderless', fullArt: true, promoTypes: ['poster'], setType: 'box',
  })), false);
});

test('Lightning Bolt sos 113 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ layout: 'prepare', setType: 'expansion', typeLine: 'Instant' })), false);
});

test('Lightning Bolt clb 401 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ frameEffects: ['showcase'], setType: 'draft_innovation', typeLine: 'Instant' })), false);
});

test('Lightning Bolt p09 146 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ frame: '2003', setType: 'promo', oversized: true, typeLine: 'Instant' })), false);
});

test('Lightning Bolt hbg 926 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ setType: 'alchemy', digital: true, typeLine: 'Instant' })), false);
});

test('Lightning Bolt pf19 1 is not reconstructable', () => {
  assert.equal(isReconstructable(card({ fullArt: true, frameEffects: [], setType: 'promo', typeLine: 'Instant' })), false);
});

test('Forest zen 246 is reconstructable', () => {
  assert.equal(isReconstructable(card({
    frame: '2003', fullArt: true, typeLine: 'Basic Land - Forest', setType: 'expansion',
  })), true);
});

test('Plains zen 2003 full-art non-land is not reconstructable', () => {
  assert.equal(isReconstructable(card({
    frame: '2003', fullArt: true, typeLine: 'Creature - Elf', setType: 'expansion',
  })), false);
});

test('Sauron ltr UB extended art is reconstructable', () => {
  assert.equal(isReconstructable(card({
    frameEffects: ['extendedart'], promoTypes: ['universesbeyond', 'boosterfun'], setType: 'expansion', typeLine: 'Legendary Creature',
  })), true);
});

test('Forest dft 511 is not reconstructable', () => {
  assert.equal(isReconstructable(card({
    fullArt: true, borderColor: 'yellow', frameEffects: ['fullart', 'inverted'], typeLine: 'Basic Land - Forest',
  })), false);
});

test('UNF borderless inverted full-art Forest is reconstructable', () => {
  assert.equal(isReconstructable(card({
    fullArt: true, borderColor: 'borderless', frameEffects: ['inverted'], typeLine: 'Basic Land - Forest', setCode: 'unf', setType: 'funny',
  })), true);
});

test('Forest lci full-art basic without a cardconjurer pack is not reconstructable', () => {
  assert.equal(isReconstructable(card({
    frame: '2015', fullArt: true, borderColor: 'black', typeLine: 'Basic Land - Forest', setCode: 'lci', setType: 'expansion',
  })), false);
});

test('Forest sld 2120 is not reconstructable', () => {
  assert.equal(isReconstructable(card({
    fullArt: true, textless: true, typeLine: 'Basic Land - Forest', setType: 'box',
  })), false);
});

test('Forest sld 2544 is not reconstructable', () => {
  assert.equal(isReconstructable(card({
    fullArt: true, borderColor: 'borderless', typeLine: 'Basic Land - Forest', setType: 'box',
  })), false);
});
