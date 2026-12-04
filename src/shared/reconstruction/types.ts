import { z } from 'zod';

/**
 * Shared contracts of the card reconstruction engine.
 * Geometry is always expressed as fractions (0-1) of the card canvas described by the recipe.
 */

const short = (max: number) => z.string().max(max);
const colorKeys = z.array(z.enum(['W', 'U', 'B', 'R', 'G'])).max(5);

/** Scryfall printing data kept to pick and rebuild the original frame. */
export const printingMetaSchema = z.object({
  /** Scryfall `frame`: 1993, 1997, 2003, 2015, future. */
  frame: short(20),
  frameEffects: z.array(short(40)).max(20),
  /** Scryfall `border_color`: black, white, borderless, silver, gold, yellow. */
  borderColor: short(20),
  fullArt: z.boolean(),
  layout: short(40),
  rarity: short(20),
  setCode: short(10),
  lang: short(10),
  collectorNumber: short(20),
  securityStamp: short(20).optional(),
  /** Scryfall `promo_types` (e.g. universesbeyond, boosterfun). */
  promoTypes: z.array(short(40)).max(20).optional(),
  /** Scryfall `set_type` (core, expansion, box, ...). */
  setType: short(30).optional(),
  /** Which face this side shows; set by `cardSide` for the back. */
  side: z.number().int().min(0).max(9).optional(),
  faces: z.array(z.object({
    typeLine: short(300),
    colors: colorKeys.optional(),
    colorIndicator: colorKeys.optional()
  })).max(10)
});
export type PrintingMeta = z.infer<typeof printingMetaSchema>;

/** Frame families a card face can be forced into, whatever its printings look like. `modern` and `classic` are separate frame kinds. */
export const enginePresets = ['retro', '2003', 'future', 'extendedart', 'borderless', 'etched', 'fullart'] as const;
export type EnginePreset = typeof enginePresets[number];

export type Bounds = { x: number; y: number; w: number; h: number };

/** One image of the frame stack, drawn bottom to top. */
export type FrameLayer = {
  /** Path relative to the cardconjurer repository root, e.g. `img/frames/m15/regular/m15FrameW.png`. */
  file: string;
  /** Mask images (same root) intersected with the layer, as cardconjurer does with `destination-in`. */
  masks?: string[];
  /** Placement on the card; full card when omitted. */
  bounds?: Bounds;
  /** Keep only the right half, for two-color frames. */
  rightHalf?: boolean;
  opacity?: number;
};

export type TextAlign = 'left' | 'center' | 'right';

/** One text area of a recipe, in card fractions. `size` is a fraction of the card height. */
export type TextBox = Bounds & {
  /** cardconjurer font id: belerenb, belerenbsc, mplantin, mplantini, matrix, matrixb, goudymedieval, plantinsemibold, gothammedium... */
  font: string;
  size: number;
  color: string;
  align: TextAlign;
  oneLine?: boolean;
  /** One character per line, top to bottom (the Kamigawa basic land titles). */
  vertical?: boolean;
  /** Vertically center the text block, as cardconjurer does for rules text. */
  centerVertically?: boolean;
  shadow?: { x: number; y: number; color: string };
  outline?: { width: number; color: string };
  /** Mana cost box: symbols drawn right to left with this diameter (fraction of card height). */
  manaCost?: {
    diameter: number; spacing: number; shadow?: { x: number; y: number };
    /** Absolute position (fractions of the card) of each symbol, in cost order, instead of a right-aligned row. */
    placement?: { x: number[]; y: number[] };
    /** Repository path prefix of per-symbol images, e.g. `img/manaSymbols/future/f` + `1` + `.png`. */
    symbolPrefix?: string;
  };
  /** Degrees, clockwise. */
  rotation?: number;
};

export type SpecialLayout =
  | 'normal' | 'planeswalker' | 'saga' | 'class' | 'case' | 'leveler' | 'split' | 'aftermath'
  | 'flip' | 'adventure' | 'battle' | 'mutate' | 'prototype' | 'token' | 'emblem' | 'planar';

export type BottomInfoStyle = 'm15' | 'eighth' | 'seventh' | 'old' | 'none';

/**
 * Which field of the card fills a text box. Keys of `Recipe.text` use these names;
 * special layouts may add their own (e.g. `ability0`, `chapter1`, `title2`, `rules2`).
 */
export type TextKey = 'mana' | 'title' | 'type' | 'rules' | 'pt' | 'loyalty' | 'defense' | string;

export type Recipe = {
  /** cardconjurer pack id, e.g. `M15Regular-1`, `Seventh`, `Saga`. */
  pack: string;
  /** Canvas size the pack was authored for, in pixels (e.g. 1500x2100, or 2100x1500 when landscape). */
  width: number;
  height: number;
  landscape: boolean;
  layers: FrameLayer[];
  art: Bounds;
  setSymbol?: Bounds & { horizontal: TextAlign; vertical: 'top' | 'center' | 'bottom' };
  text: Record<TextKey, TextBox>;
  layout: SpecialLayout;
  bottomInfo: BottomInfoStyle;
  /** Fonts the recipe needs, as cardconjurer font ids. */
  fonts: string[];
};

/** Card content a recipe is filled with. */
export type RecipeInput = {
  printing?: PrintingMeta;
  /** Front (false) or back (true) face of a double-faced card. */
  back: boolean;
  name: string;
  mana: string;
  type: string;
  rules: string;
  flavor: string;
  power: string;
  toughness: string;
  loyalty: string;
  defense: string;
  artist: string;
  /** Color identity used for the frame, already resolved (mana cost, indicator, or land rules). */
  colors: Array<'W' | 'U' | 'B' | 'R' | 'G'>;
  /** Mana cost of each face of a two-face card, to color halves whose printing data has no face colors. */
  faceMana?: string[];
  /** Forces the family: `modern` = M15, `classic` = Seventh, or an engine preset. On a card with a printing the family replaces the printing's frame look. */
  family?: 'modern' | 'classic' | EnginePreset;
};

/** One piece of parsed card text. */
export type TextRun =
  | { kind: 'text'; text: string; italic: boolean; bold: boolean; color?: string }
  | { kind: 'symbol'; symbol: string }
  | { kind: 'newline' }
  /** `{lns}`: line break without paragraph spacing. */
  | { kind: 'softNewline' }
  /** Separator bar before flavor text. */
  | { kind: 'flavorBar' }
  | { kind: 'bullet' };

/** Raw text option captured from a cardconjurer pack, before normalization. */
export type PackTextOption = {
  name?: string; x: number; y: number; width: number; height: number;
  size?: number; font?: string; color?: string; align?: string; oneLine?: boolean; vertical?: boolean;
  shadowX?: number; shadowY?: number; manaCost?: boolean; manaSpacing?: number;
  rotation?: number; [key: string]: unknown;
};

export type PackFrame = {
  name: string;
  src: string;
  masks?: Array<{ src: string; name: string }>;
  bounds?: { x: number; y: number; width: number; height: number };
};

/** Everything extracted from one cardconjurer pack file. */
export type PackData = {
  frames: PackFrame[];
  version?: {
    name?: string;
    canvas?: [number, number];
    landscape?: boolean;
    art?: { x: number; y: number; width: number; height: number };
    setSymbol?: { x: number; y: number; width: number; height: number; horizontal?: string; vertical?: string };
    text?: Record<string, PackTextOption>;
    replacementMasks?: Record<string, string>;
    bottomInfo?: string;
  };
};

export type PackCatalog = {
  /** cardconjurer commit the data was extracted from; also used in download URLs. */
  sha: string;
  packs: Record<string, PackData>;
  /** cardconjurer font id -> file path in the repository (e.g. `fonts/beleren-b.ttf`). */
  fonts: Record<string, string>;
  /** Every repository path the app may download (frames, masks, fonts, set symbols pattern excluded). */
  files: string[];
};
