import type { BottomInfoStyle, SpecialLayout } from './types.ts';

/**
 * The Scryfall -> cardconjurer pack mapping, in one place.
 * Pack names are keys of `packs.json` (file name without `pack` and `.js`).
 * Candidate lists are tried in order; the first pack that exists with a usable version wins.
 */

/** One way of building a frame of a given family; extra packs supply style-specific images. */
export type FamilyVariant = {
  /** Pack that owns the text boxes, art, set symbol and base frame images. */
  pack: string;
  /** Pack with the legendary crowns (`<Color> Legend Crown` frames). */
  crowns?: string;
  /** Pack with the Nyx inner crowns. */
  innerCrowns?: string;
  /** Pack whose frame images replace the base ones for enchantment creatures/artifacts. */
  nyx?: string;
  /** Frame name variant inside `pack` itself (`White Nyx Frame`). */
  nyxVariant?: string;
  /** Pack whose frame images replace the base ones for snow permanents. */
  snow?: string;
  /** Packs searched when `pack` has no frame for a letter (old gold frame lives in `Legends`). */
  extra?: string[];
};

/** Scryfall `frame` -> preferred variants. */
export const yearFamilies: Record<string, FamilyVariant[]> = {
  '1993': [{ pack: 'ABU', extra: ['Legends'] }, { pack: 'OldFloating' }],
  '1997': [{ pack: 'Seventh' }],
  '2003': [{ pack: '8th', crowns: '8thLegendCrowns', nyxVariant: 'Nyx', snow: '8thSnow' }],
  '2015': [
    { pack: 'M15RegularNew', crowns: 'M15LegendCrownsNew', innerCrowns: 'M15InnerCrownsNew', nyx: 'M15NyxNew', snow: 'SnowNew' },
    { pack: 'M15Regular-1', crowns: 'M15LegendCrowns', innerCrowns: 'M15InnerCrowns', nyx: 'M15Nyx', snow: 'M15Snow' },
  ],
  future: [{ pack: 'FutureRegular' }],
};

/** Variants used for frame effects on the 2015 frame. */
export const styleFamilies = {
  extendedart: { pack: 'M15ExtendedArtNew', crowns: 'M15LegendCrownsFloatingNew', innerCrowns: 'M15InnerCrownsNew' },
  borderless: { pack: 'Borderless', crowns: 'M15LegendCrownsFloatingNew', innerCrowns: 'M15InnerCrownsNew' },
  etched: { pack: 'Etched', crowns: 'LegendCrownsEtched', innerCrowns: 'InnerCrownsEtched' },
  fullart: { pack: 'FullArtNew', crowns: 'M15LegendCrownsNew', innerCrowns: 'M15InnerCrownsNew' },
} satisfies Record<string, FamilyVariant>;

/** Universes Beyond variants of the 2015 frame, used when Scryfall security_stamp is 'triangle'. */
export const ubFamilies = {
  normal: { pack: 'UBNew', crowns: 'UBLegendCrownsNew', innerCrowns: 'M15InnerCrownsNew', nyxVariant: 'Enchantment' },
  extendedart: { pack: 'UBExtendedArtNew', crowns: 'UBLegendCrownsFloatingNew', innerCrowns: 'M15InnerCrownsNew', nyxVariant: 'Enchantment' },
} satisfies Record<string, FamilyVariant>;

/** Full-art basic lands (Zendikar style, also used for Battle for Zendikar full-art basics): textless frames plus a big mana symbol in the type bar. */
export const fullArtBasicFamily: FamilyVariant = { pack: 'ZendikarBasic-1' };
/** Packs with the big basic-land mana symbol images ('Island Watermark' ...) drawn in the text box of regular basics, in order of preference. */
export const basicWatermarkPacks = ['M15LandsNew', 'M15Lands'];

/** Packs with the holo stamp images (frame names like `White Holo Stamp`, `Acorn Holo Stamp`). */
export const holoStampPacks = { regular: 'M15HoloStamps', planeswalker: 'PlaneswalkerHoloStamps' };

/** Pack whose frames replace the colored ones for devoid cards. */
export const devoidFrames = 'M15Devoid';
/** Pack with the miracle overlay. */
export const miraclePack = 'M15Miracle';
/** Pack with the white/silver/gold border replacement. */
export const bordersPack = 'M15Borders';
/** Pack with the transform icons (sun, moon, ...). */
export const transformIconsPack = 'M15TransformTypes';

/** Special layouts that map to one pack regardless of the frame year. */
export const layoutPacks: Record<string, { packs: string[]; layout: SpecialLayout }> = {
  split: { packs: ['Split'], layout: 'split' },
  aftermath: { packs: ['Aftermath'], layout: 'aftermath' },
  room: { packs: ['Room'], layout: 'split' },
  flip: { packs: ['Flip'], layout: 'flip' },
  adventure: { packs: ['Adventure'], layout: 'adventure' },
  saga: { packs: ['SagaRegular'], layout: 'saga' },
  sagaCreature: { packs: ['SagaCreature'], layout: 'saga' },
  class: { packs: ['Class'], layout: 'class' },
  case: { packs: ['Case'], layout: 'case' },
  leveler: { packs: ['Leveler'], layout: 'leveler' },
  mutate: { packs: ['M15Mutate'], layout: 'mutate' },
  prototype: { packs: ['Prototype'], layout: 'prototype' },
  battle: { packs: ['Battle'], layout: 'battle' },
  token: { packs: ['TokenRegular-1', 'TokenRegularM15'], layout: 'token' },
  emblem: { packs: ['Emblem'], layout: 'emblem' },
  planar: { packs: ['Planechase'], layout: 'planar' },
  planeswalker: { packs: ['PlaneswalkerRegular'], layout: 'planeswalker' },
  planeswalkerTall: { packs: ['PlaneswalkerTall', 'PlaneswalkerRegular'], layout: 'planeswalker' },
};

/** Double-faced layouts: front and back pack candidates by frame year family. */
export type DfcFamily = {
  front: string[]; back: string[];
  frontNyx?: string[]; backNyx?: string[]; frontSnow?: string[]; backSnow?: string[];
  crowns?: string;
};
export const dfcFamilies: Record<string, DfcFamily> = {
  transform2015: {
    front: ['M15TransformFront'], back: ['M15TransformBackNew', 'M15TransformBack'],
    frontNyx: ['M15TransformNyxFront'], backNyx: ['M15TransformNyxBackNew', 'M15TransformNyxBack'],
    frontSnow: ['M15TransformSnowFront'], backSnow: ['M15TransformSnowBackNew', 'M15TransformSnowBack'],
    crowns: 'TransformLegendCrowns',
  },
  transform2003: { front: ['8thTransformFront'], back: ['8thTransformBack'], crowns: '8thLegendCrowns' },
  modal: { front: ['ModalRegular'], back: ['ModalRegular'], frontNyx: ['ModalNyx'], backNyx: ['ModalNyx'], frontSnow: ['ModalSnow'], backSnow: ['ModalSnow'], crowns: 'ModalLegendCrowns' },
  planeswalkerTransform: { front: ['PlaneswalkerTransformFront'], back: ['PlaneswalkerTransformBack'] },
  planeswalkerModal: { front: ['PlaneswalkerMDFC'], back: ['PlaneswalkerMDFC'] },
  sagaTransform: { front: ['SagaCreatureFront', 'SagaDFC'], back: ['SagaCreatureBack', 'SagaDFC'] },
};

/** Transform icon frames in `M15TransformTypes` by Scryfall frame effect: [front, back]. */
export const transformIcons: Record<string, [string, string]> = {
  sunmoondfc: ['Sun', 'Crescent Moon'],
  compasslanddfc: ['Compass', 'Land'],
  mooneldrazidfc: ['Crescent Moon', 'Emrakul'],
  originpwdfc: ['Planeswalker Ember', 'Planeswalker Spark'],
  default: ['Up Arrow', 'Down Arrow'],
};

/** Bottom info style of a pack. First matching pattern wins; default is the M15 style. */
export const bottomInfoByPack: Array<[RegExp, BottomInfoStyle]> = [
  [/^(ABU|Fourth|Legends|OldFloating|OldSaga)$/, 'old'],
  [/^Seventh/, 'seventh'],
  [/^8th/, 'eighth'],
  [/^FutureRegular$/, 'eighth'],
];

export const colorNames: Record<string, string> = {
  W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green',
  M: 'Multicolored', A: 'Artifact', L: 'Land', C: 'Colorless', V: 'Vehicle',
};

/** What a pack mask draws and which color it takes; `rank` orders layers bottom (low) to top. */
export type MaskRole = 'pinline' | 'pinlineOnly' | 'rules' | 'typeTitle' | 'frame';
export const maskRoles: Record<string, { role: MaskRole; rank: number; needs?: 'loyalty' | 'defense' }> = {
  border: { role: 'frame', rank: 0 },
  'no border': { role: 'frame', rank: 0 },
  'textbox pinline': { role: 'pinlineOnly', rank: 1 },
  frame: { role: 'frame', rank: 2 },
  twins: { role: 'frame', rank: 2 },
  banner: { role: 'rules', rank: 3 },
  defense: { role: 'frame', rank: 3, needs: 'defense' },
  loyalty: { role: 'frame', rank: 3, needs: 'loyalty' },
  rules: { role: 'rules', rank: 4 },
  text: { role: 'rules', rank: 4 },
  'text boxes': { role: 'rules', rank: 4 },
  'rules (top)': { role: 'rules', rank: 4 },
  'rules (middle)': { role: 'rules', rank: 4 },
  'rules (bottom)': { role: 'rules', rank: 4 },
  'level (middle)': { role: 'rules', rank: 4 },
  'level (bottom)': { role: 'rules', rank: 4 },
  title: { role: 'typeTitle', rank: 5 },
  type: { role: 'typeTitle', rank: 6 },
  pinline: { role: 'pinline', rank: 7 },
  pinlines: { role: 'pinline', rank: 7 },
};
