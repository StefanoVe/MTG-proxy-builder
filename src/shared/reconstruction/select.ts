import type {
  BottomInfoStyle, Bounds, EnginePreset, FrameLayer, PackCatalog, PackData, PackFrame, PackTextOption, PrintingMeta, Recipe,
  RecipeInput, SpecialLayout, TextAlign, TextBox,
} from './types.ts';
import { italicVariant } from './fonts.ts';
import { planeswalkerAbilities } from './layouts.ts';
import {
  basicWatermarkPacks, bordersPack, enginePresetFrames, forcedFamilyFrames, bottomInfoByPack, colorNames, devoidFrames, dfcFamilies, fullArtBasicDefaults,
  fullArtBasicPackNames, fullArtBasicPacksBySet, holoStampPacks, layoutPacks, maskRoles, miraclePack, styleFamilies,
  transformIcons, transformIconsPack, ubFamilies, yearFamilies,
} from './pack-table.ts';
import type { DfcFamily, FamilyVariant, MaskRole } from './pack-table.ts';

type Color = 'W' | 'U' | 'B' | 'R' | 'G';
const COLORS: Color[] = ['W', 'U', 'B', 'R', 'G'];
const DEFAULT_CANVAS: [number, number] = [2010, 2814];

type RawMask = { src: string; name: string };
type RawVersion = NonNullable<PackData['version']>;

// ---------------------------------------------------------------------------
// Colors (ported from autoFrame() in cardconjurer)
// ---------------------------------------------------------------------------

function landColors(rulesText: string, type: string): Color[] {
  let rules = rulesText;
  let cut = rules.indexOf('{flavor}');
  if (cut === -1) cut = rules.indexOf('{oldflavor}');
  if (cut !== -1) rules = rules.slice(0, cut);
  const lower = rules.toLowerCase();
  const lowerType = type.toLowerCase();
  const colors: Color[] = [];
  for (const line of rules.split('\n')) {
    let at = line.indexOf('Add');
    let length = 3;
    if (at === -1) { at = line.toLowerCase().indexOf(' add'); length = 4; }
    if (at === -1) continue;
    const rest = line.slice(at + length).toLowerCase();
    for (const color of COLORS) if (rest.includes(`{${color.toLowerCase()}}`)) colors.push(color);
  }
  const basics: Array<[Color, string]> = [['W', 'plains'], ['U', 'island'], ['B', 'swamp'], ['R', 'mountain'], ['G', 'forest']];
  for (const [color, word] of basics) {
    if (!colors.includes(color) && (lower.includes(word) || lowerType.includes(word))) colors.push(color);
  }
  if (lower.includes('search') && colors.length === 0) {
    const tutor = rules.includes('into your hand')
      || (rules.includes('tapped') && !lower.includes('enters the battlefield tapped') && !lower.includes('untap'));
    return tutor ? [] : [...COLORS];
  }
  if (colors.length === 0 && /any color|any one color|choose a color|any combination of colors/.test(rules)) return [...COLORS];
  return colors;
}

const isBasicLand = (type: string) => /\bBasic\b/.test(type) && /\bLand\b/.test(type);

/**
 * Colors the frame is built from: land colors from rules text and basic types for lands,
 * mana cost colors otherwise, falling back to the resolved colors (tokens, color indicators).
 */
export function frameColors(input: Pick<RecipeInput, 'type' | 'rules' | 'mana' | 'colors'>): Color[] {
  if (input.type.toLowerCase().includes('land')) return landColors(input.rules, input.type);
  const ordered = [...new Set(input.mana.toUpperCase().split('').filter((char): char is Color => (COLORS as string[]).includes(char)))];
  return ordered.length > 0 ? ordered : [...input.colors];
}

// ---------------------------------------------------------------------------
// cardFrameProperties (ported from creator-23.js)
// ---------------------------------------------------------------------------

export type FrameProps = {
  pinline: string; pinlineRight?: string; rules: string; rulesRight?: string;
  typeTitle: string; pt?: string; frame: string; frameRight?: string;
};
type FrameStyle = 'Seventh' | 'Borderless' | 'Etched' | undefined;

const FLIPPED_PAIRS = ['UW', 'BW', 'RB', 'GB', 'BU', 'RU', 'GR', 'WR', 'WG', 'UG'];

export function frameProps(colorsIn: string[], mana: string, type: string, hasPower: boolean, style?: FrameStyle): FrameProps {
  let colors = colorsIn.map((color) => color.toUpperCase());
  if (FLIPPED_PAIRS.includes(colors.join(''))) colors = [...colors].reverse();
  const isLand = type.includes('Land');
  const isHybrid = mana.includes('/');

  let rules: string;
  if (style === 'Seventh') {
    if (isLand) rules = colors.length === 0 || colors.length > 2 ? 'L' : `${colors[0]}L`;
    else if (colors.length === 1) rules = colors[0];
    else if (colors.length >= 2) rules = 'M';
    else rules = type.includes('Artifact') ? 'A' : 'C';
  } else if (isLand) {
    rules = colors.length === 0 ? 'L' : colors.length > 2 ? 'ML' : `${colors[0]}L`;
  } else if (colors.length > 2) {
    rules = style === 'Etched' && type.includes('Artifact') ? 'A' : 'M';
  } else if (colors.length !== 0) {
    rules = colors[0];
  } else if (style === 'Borderless' && !type.includes('Artifact')) {
    rules = 'C';
  } else {
    rules = 'A';
  }

  let rulesRight: string | undefined;
  if (colors.length === 2) {
    if (isLand) rulesRight = `${colors[1]}L`;
    else if (style !== 'Seventh') rulesRight = colors[1];
  }

  let pinline = rules;
  let pinlineRight = rulesRight;
  if (style === 'Seventh' && isLand && colors.length >= 2) { pinline = 'L'; pinlineRight = undefined; }

  let typeTitle: string;
  if (colors.length >= 2) {
    typeTitle = (isHybrid || isLand) ? (colors.length >= 3 ? 'M' : 'L') : 'M';
  } else if (isLand) {
    if (colors.length === 0) typeTitle = 'L';
    else if (style === 'Etched') typeTitle = colors[0];
    else typeTitle = `${colors[0]}L`;
  } else if (colors.length === 1) {
    typeTitle = colors[0];
  } else if (style === 'Borderless' && !type.includes('Artifact')) {
    typeTitle = 'C';
  } else {
    typeTitle = 'A';
  }

  let pt: string | undefined;
  if (hasPower) pt = type.includes('Vehicle') ? 'V' : typeTitle === 'L' ? 'C' : typeTitle;

  let frame: string;
  if (style === 'Seventh') frame = isLand ? 'L' : pinline;
  else if (isLand) frame = style === 'Etched' ? (colors.length > 2 ? 'M' : colors.length > 0 ? colors[0] : 'L') : 'L';
  else if (type.includes('Vehicle')) frame = 'V';
  else if (type.includes('Artifact')) frame = 'A';
  else if (colors.length > 2) frame = 'M';
  else if (colors.length === 2) frame = isHybrid || style === 'Etched' ? colors[0] : 'M';
  else if (colors.length === 1) frame = colors[0];
  else frame = 'L';

  let frameRight: string | undefined;
  if (!(type.includes('Vehicle') || type.includes('Artifact')) && colors.length === 2 && (isHybrid || style === 'Etched')) {
    frameRight = colors[1];
  }
  return { pinline, pinlineRight, rules, rulesRight, typeTitle, pt, frame, frameRight };
}

// ---------------------------------------------------------------------------
// Catalog access
// ---------------------------------------------------------------------------

const fileSets = new WeakMap<PackCatalog, Set<string>>();
function fileSet(catalog: PackCatalog): Set<string> {
  let set = fileSets.get(catalog);
  if (!set) { set = new Set(catalog.files); fileSets.set(catalog, set); }
  return set;
}

function versionOf(catalog: PackCatalog, name: string): RawVersion | undefined {
  return catalog.packs[name]?.version;
}

/** A pack is usable when it has a version with title and type boxes and most of its images exist. */
function usable(catalog: PackCatalog, name: string, requireType = true): boolean {
  const pack = catalog.packs[name];
  const text = pack?.version?.text;
  if (!pack || !text || !text.title || (requireType && !text.type)) return false;
  const files = fileSet(catalog);
  const present = pack.frames.filter((frame) => files.has(frame.src)).length;
  return pack.frames.length > 0 && present / pack.frames.length >= 0.8;
}

function firstUsable(catalog: PackCatalog, names: string[], fallback: string): string {
  return names.find((name) => usable(catalog, name)) ?? fallback;
}

// ---------------------------------------------------------------------------
// Pack selection
// ---------------------------------------------------------------------------

export type Spec = {
  pack: string;
  layout: SpecialLayout;
  /** Pack providing the frame images (differs from `pack` for nyx/snow/devoid styles). */
  frames: string;
  /** Extra packs searched for frames missing in `frames`. */
  extra: string[];
  /** Name variant tried before the plain frame name, e.g. `Nyx`. */
  variant?: string;
  /** `(Front)`/`(Back)` tag of frame names in double-faced packs. */
  tag?: 'Front' | 'Back';
  crowns?: string;
  innerCrowns?: string;
  style: FrameStyle;
  borderless: boolean;
  devoid: boolean;
  nyx: boolean;
  /** Which two-face arrangement the layout needs. */
  special: 'none' | 'split' | 'room' | 'adventure' | 'planar' | 'single';
  icon?: string;
};

const ABILITY_LINE = /\S/;

function pickVariant(catalog: PackCatalog, variants: FamilyVariant[]): FamilyVariant {
  return variants.find((variant) => usable(catalog, variant.pack)) ?? variants[variants.length - 1];
}

/** Full-art basic land pack: the set's own pack, then the snow, Universes Beyond and regular fallbacks. Set packs may lack a type box. */
function fullArtBasicPack(catalog: PackCatalog, input: RecipeInput): string | undefined {
  const printing = input.printing;
  if (!printing?.fullArt || !isBasicLand(input.type)) return undefined;
  if (printing.frame !== '2003' && printing.frame !== '2015') return undefined;
  const ub = printing.promoTypes?.includes('universesbeyond') || printing.securityStamp === 'triangle';
  const candidates = [
    fullArtBasicPacksBySet[printing.setCode.toLowerCase()],
    /\bSnow\b/.test(input.type) ? fullArtBasicDefaults.snow : undefined,
    ub ? fullArtBasicDefaults.ub : undefined,
    fullArtBasicDefaults.regular,
    'ZendikarBasic-1',
  ];
  return candidates.find((pack): pack is string => !!pack && usable(catalog, pack, false));
}

const isEnginePreset = (family: RecipeInput['family']): family is EnginePreset => !!family && family in enginePresetFrames;
const isForced = (input: RecipeInput) => isEnginePreset(input.family) || (!!input.printing && !!input.family);
// Frame effects that belong to the card itself, not to the look of one printing.
const intrinsicEffects = ['legendary', 'enchantment', 'nyxtouched', 'snow', 'devoid', 'miracle'];

/**
 * A forced family (an engine preset, or modern/classic on a card with a printing) replaces the look of the printing: the frame year, frame effects and border come from the preset,
 * while the layout and the card's own traits (legendary, snow, devoid, ...) stay.
 */
function withPreset(input: RecipeInput): RecipeInput {
  const { family } = input;
  if (!family || !isForced(input)) return input;
  const preset = forcedFamilyFrames[family];
  const base = input.printing;
  const own = base ? base.frameEffects.filter((effect) => intrinsicEffects.includes(effect)) : [
    ...(/enchantment (creature|artifact)/i.test(input.type) ? ['enchantment'] : []),
    ...(/snow/i.test(input.type) ? ['snow'] : []),
  ];
  const printing: PrintingMeta = {
    layout: 'normal', rarity: 'common', setCode: '', lang: 'en', collectorNumber: '', faces: [],
    ...base,
    frame: preset.frame,
    frameEffects: [...own, ...preset.effects],
    borderColor: preset.borderless ? 'borderless' : 'black',
    fullArt: !!preset.fullArt,
    securityStamp: undefined, promoTypes: undefined,
  };
  return { ...input, printing };
}

/** Whether the preset can draw the card: layout-driven frames (planeswalker, split, saga, token...) do not follow the preset. */
export function presetApplies(input: RecipeInput, preset: EnginePreset, catalog: PackCatalog): boolean {
  const spec = resolveSpec({ ...input, family: preset }, catalog);
  if (!(spec.layout === 'normal' && spec.special === 'none' && usable(catalog, spec.pack))) return false;
  // Double-faced frames ignore most presets; offer only the ones that change the frame.
  if (['transform', 'meld', 'modal_dfc'].includes(input.printing?.layout ?? '')) {
    const base = resolveSpec({ ...input, family: undefined }, catalog);
    return base.pack !== spec.pack || base.frames !== spec.frames;
  }
  return true;
}

function resolveSpec(raw: RecipeInput, catalog: PackCatalog): Spec {
  const input = withPreset(raw);
  const forced = isForced(raw);
  const printing = input.printing;
  const effects = new Set(printing?.frameEffects ?? []);
  const type = input.type;
  const layoutName = printing?.layout ?? 'normal';
  const year = printing ? printing.frame : input.family === 'classic' ? '1997' : '2015';
  const isBack = input.back;

  const nyx = effects.has('nyxtouched') || effects.has('enchantment')
    || (!printing && /enchantment (creature|artifact)/i.test(type));
  const snow = effects.has('snow') || (!printing && /snow/i.test(type));
  const devoid = effects.has('devoid');
  const borderless = printing?.borderColor === 'borderless';
  const lines = input.rules.split('\n').filter((line) => ABILITY_LINE.test(line));

  const base: Spec = {
    pack: '', layout: 'normal', frames: '', extra: [], style: undefined, borderless, devoid, nyx, special: 'none',
  };
  const done = (spec: Partial<Spec> & { pack: string }): Spec => {
    const result = { ...base, ...spec } as Spec;
    if (!result.frames) result.frames = result.pack;
    return result;
  };

  // Layout-driven packs.
  const isRoom = type.includes('Room');
  const kind = ((): keyof typeof layoutPacks | 'dfc' | 'modal' | 'normal' => {
    if (layoutName === 'token' || layoutName === 'double_faced_token' || /^Token\b/.test(type)) return 'token';
    if (layoutName === 'emblem' || /^Emblem\b/.test(type)) return 'emblem';
    if (layoutName === 'planar') return 'planar';
    if (layoutName === 'battle' || type.includes('Battle')) return isBack ? 'dfc' : 'battle';
    if (layoutName === 'split' || layoutName === 'aftermath') {
      if (isRoom) return 'room';
      return layoutName === 'aftermath' || /\bAftermath\b/.test(input.rules) ? 'aftermath' : 'split';
    }
    if (layoutName === 'flip') return 'flip';
    if (layoutName === 'adventure') return 'adventure';
    if (layoutName === 'modal_dfc') return 'modal';
    if (layoutName === 'transform' || layoutName === 'meld') return 'dfc';
    if (layoutName === 'leveler' || /^Level up\b/m.test(input.rules)) return 'leveler';
    if (layoutName === 'saga' || /\bSaga\b/.test(type)) return 'saga';
    if (layoutName === 'class' || /\bClass\b/.test(type)) return 'class';
    if (layoutName === 'case' || /\bCase\b/.test(type)) return 'case';
    if (layoutName === 'prototype') return 'prototype';
    if (layoutName === 'mutate' || /^Mutate\b/m.test(input.rules)) return 'mutate';
    if (type.includes('Planeswalker')) return 'planeswalker';
    return 'normal';
  })();

  if (kind === 'dfc' || kind === 'modal') {
    const sided = (family: DfcFamily, key: 'front' | 'back') => {
      const nyxKey = key === 'front' ? 'frontNyx' : 'backNyx';
      const snowKey = key === 'front' ? 'frontSnow' : 'backSnow';
      const pack = firstUsable(catalog, family[key], family[key][family[key].length - 1]);
      const styled = nyx ? family[nyxKey] : snow ? family[snowKey] : undefined;
      const frames = styled ? firstUsable(catalog, styled, pack) : pack;
      return { pack, frames };
    };
    const side: 'front' | 'back' = isBack ? 'back' : 'front';
    const isPW = type.includes('Planeswalker');
    const isSaga = /\bSaga\b/.test(type);
    const familyKey = kind === 'modal'
      ? (isPW ? 'planeswalkerModal' : 'modal')
      : isPW ? 'planeswalkerTransform' : isSaga ? 'sagaTransform' : year === '2003' ? 'transform2003' : 'transform2015';
    const family = dfcFamilies[familyKey];
    const { pack, frames } = sided(family, side);
    const tagged = kind === 'modal' || isPW;
    const effect = [...effects].find((name) => name in transformIcons);
    const iconPair = transformIcons[effect ?? 'default'];
    return done({
      pack, frames, layout: isPW ? 'planeswalker' : isSaga ? 'saga' : 'normal',
      tag: tagged ? (isBack ? 'Back' : 'Front') : undefined,
      crowns: isPW || isSaga ? undefined : family.crowns,
      innerCrowns: undefined,
      variant: nyx && frames === pack ? 'Nyx' : undefined,
      icon: kind === 'dfc' && (familyKey === 'transform2015' || familyKey === 'transform2003') ? iconPair[isBack ? 1 : 0] : undefined,
    });
  }

  if (kind !== 'normal') {
    let key: keyof typeof layoutPacks = kind;
    if (kind === 'planeswalker') {
      key = planeswalkerAbilities(input.rules).abilities.length >= 4 ? 'planeswalkerTall' : 'planeswalker';
    }
    if (kind === 'saga' && /Creature/.test(type)) key = 'sagaCreature';
    const entry = layoutPacks[key];
    const pack = firstUsable(catalog, entry.packs, entry.packs[entry.packs.length - 1]);
    const special: Spec['special'] = kind === 'split' || kind === 'aftermath' ? 'split'
      : kind === 'room' ? 'room' : kind === 'adventure' ? 'adventure' : kind === 'planar' ? 'planar'
        : kind === 'emblem' ? 'single' : 'none';
    return done({
      pack, layout: entry.layout, special,
      variant: kind === 'room' ? 'Nyx' : undefined,
      frames: kind === 'prototype' ? firstUsable(catalog, ['M15RegularNew', 'M15Regular-1'], pack) : undefined,
    });
  }

  const fullArtPack = fullArtBasicPack(catalog, input);
  if (fullArtPack) return done({ pack: fullArtPack, frames: fullArtPack });

  // Frame-year families with frame-effect overrides (2015 frame only).
  const familyYear = year in yearFamilies ? year : '2015';
  let variant: FamilyVariant = pickVariant(catalog, yearFamilies[familyYear]);
  let style: FrameStyle;
  if (familyYear === '2015' && printing) {
    const isLand = type.includes('Land');
    const override = effects.has('etched') ? styleFamilies.etched
      : borderless ? styleFamilies.borderless
        : effects.has('extendedart') ? styleFamilies.extendedart
          : printing.fullArt && (isLand || forced) ? styleFamilies.fullart : undefined;
    if (override && usable(catalog, override.pack)) {
      variant = { ...override };
      style = override === styleFamilies.etched ? 'Etched' : override === styleFamilies.borderless ? 'Borderless' : undefined;
    }
    const ub = printing.securityStamp === 'triangle' || (printing.promoTypes ?? []).includes('universesbeyond');
    if (ub && (override === undefined || override === styleFamilies.extendedart)) {
      const ubVariant = effects.has('extendedart') ? ubFamilies.extendedart : ubFamilies.normal;
      if (usable(catalog, ubVariant.pack)) {
        variant = { ...ubVariant };
        style = undefined;
      }
    }
  }
  if (familyYear === '1997') style = 'Seventh';

  const tryStyled = nyx ? variant.nyx : snow ? variant.snow : undefined;
  const styledPack = tryStyled && catalog.packs[tryStyled] ? tryStyled : undefined;
  const frames = devoid && catalog.packs[devoidFrames] ? devoidFrames : styledPack ?? variant.pack;
  const usingStyleFrames = frames !== variant.pack;
  return done({
    pack: variant.pack,
    frames,
    extra: variant.extra ?? [],
    variant: nyx && !styledPack && variant.nyxVariant && !usingStyleFrames ? variant.nyxVariant : undefined,
    crowns: variant.crowns,
    innerCrowns: variant.innerCrowns,
    style,
  });
}

/** Pack of the given card, e.g. `M15RegularNew` or `Seventh`. */
export function choosePack(input: RecipeInput, catalog: PackCatalog): string {
  return resolveSpec(input, catalog).pack;
}

// ---------------------------------------------------------------------------
// Frame lookup
// ---------------------------------------------------------------------------

function colorName(letter: string): string {
  if (letter.length === 2 && letter[1] === 'L') return `${colorNames[letter[0]]} Land`;
  return colorNames[letter] ?? letter;
}

/** Letters tried, in order, when the pack has no frame for `letter`. */
function letterChain(letter: string): string[] {
  if (letter.length === 2 && letter[1] === 'L') return [letter, 'L', letter[0]];
  switch (letter) {
    case 'L': return ['L', 'A', 'C'];
    case 'C': return ['C', 'A', 'L'];
    case 'V': return ['V', 'A'];
    case 'A': return ['A', 'C'];
    case 'M': return ['M'];
    default: return [letter];
  }
}

function framePacks(spec: Spec, primary: string): string[] {
  return [...new Set([primary, spec.pack, ...spec.extra])];
}

function findFrame(
  catalog: PackCatalog, spec: Spec, packs: string[], letter: string,
  kind: 'Frame' | 'PT' | 'Crown' | 'Inner Crown' | 'Miracle' | 'Holo Stamp',
): PackFrame | undefined {
  const files = fileSet(catalog);
  const suffixes = kind === 'PT' ? ['Power/Toughness', 'PT'] : kind === 'Crown' ? ['Legend Crown'] : kind === 'Inner Crown' ? ['Inner Crown (Nyx)'] : kind === 'Miracle' ? ['Miracle Frame'] : kind === 'Holo Stamp' ? ['Holo Stamp'] : ['Frame'];
  for (const candidate of letterChain(letter)) {
    const names = new Set<string>();
    for (const suffix of suffixes) {
      const base = colorName(candidate);
      const tagged = (name: string) => spec.tag ? [`${name} (${spec.tag})`, name] : [name];
      const backPT = kind === 'PT' && spec.tag === 'Back';
      const parts = backPT ? [`${base} ${suffix} (Back)`, `${base} ${suffix}`] : kind === 'PT' ? [`${base} ${suffix}`] : [];
      if (kind !== 'PT') {
        if (spec.variant) for (const name of tagged(`${base} ${spec.variant} ${suffix}`)) parts.push(name);
        for (const name of tagged(`${base} ${suffix}`)) parts.push(name);
        if (candidate === 'C') parts.push(`Eldrazi ${suffix}`);
      }
      for (const name of parts) names.add(name.toLowerCase());
    }
    for (const packName of packs) {
      const pack = catalog.packs[packName];
      if (!pack) continue;
      for (const name of names) {
        const found = pack.frames.find((frame) => frame.name.toLowerCase() === name && files.has(frame.src));
        if (found) return found;
      }
    }
  }
  return undefined;
}

function toBounds(bounds: PackFrame['bounds']): Bounds | undefined {
  return bounds ? { x: bounds.x, y: bounds.y, w: bounds.width, h: bounds.height } : undefined;
}

function rightAlternative(name: string, masks: RawMask[]): RawMask | undefined {
  const wanted = [`${name} (Right)`, `${name}, Right Half`, `${name} (Right Half)`, `${name} Right`].map((item) => item.toLowerCase());
  return masks.find((mask) => wanted.includes(mask.name.toLowerCase()));
}

// ---------------------------------------------------------------------------
// Layers
// ---------------------------------------------------------------------------

type Staged = { rank: number; layer: FrameLayer };

function maskByName(frame: PackFrame, name: string): RawMask | undefined {
  return frame.masks?.find((mask) => mask.name === name);
}

function roleLayers(
  catalog: PackCatalog, spec: Spec, input: RecipeInput, props: FrameProps, framesPack: string,
): Staged[] {
  const files = fileSet(catalog);
  const packs = framePacks(spec, framesPack);
  const baseFrame = findFrame(catalog, spec, packs, props.frame, 'Frame');
  if (!baseFrame) return [];
  const masks = (baseFrame.masks ?? []).filter((mask) => files.has(mask.src));
  const staged: Staged[] = [];
  const hasNoBorder = masks.some((mask) => mask.name.toLowerCase() === 'no border');

  const letters = (role: MaskRole): Array<[string, boolean]> => {
    switch (role) {
      case 'pinline': return [[props.pinline, false], ...(props.pinlineRight ? [[props.pinlineRight, true] as [string, boolean]] : [])];
      case 'pinlineOnly': return [[props.pinline, false]];
      case 'rules': return [[props.rules, false], ...(props.rulesRight ? [[props.rulesRight, true] as [string, boolean]] : [])];
      case 'typeTitle': return [[props.typeTitle, false]];
      default: return [[props.frame, false], ...(props.frameRight ? [[props.frameRight, true] as [string, boolean]] : [])];
    }
  };

  for (const mask of masks) {
    const key = mask.name.toLowerCase();
    const info = maskRoles[key];
    if (!info) continue;
    if (info.needs === 'loyalty' && !input.loyalty) continue;
    if (info.needs === 'defense' && !input.defense) continue;
    if (key === 'border' && spec.borderless && hasNoBorder) continue;
    if (key === 'no border' && !(spec.borderless)) continue;
    for (const [letter, right] of letters(info.role)) {
      const frame = findFrame(catalog, spec, packs, letter, 'Frame');
      if (!frame) continue;
      const own = maskByName(frame, mask.name) ?? mask;
      if (!files.has(own.src)) continue;
      const layer: FrameLayer = { file: frame.src, masks: [own.src] };
      if (right) {
        const alt = rightAlternative(mask.name, frame.masks ?? masks);
        if (alt && files.has(alt.src)) layer.masks = [alt.src];
        else layer.rightHalf = true;
      }
      staged.push({ rank: info.rank, layer });
    }
  }
  return staged;
}

/** Colors of one face: its indicator or colors, else those of its own mana cost, else the card colors. */
function faceColors(input: RecipeInput, index: number): Color[] {
  const face = input.printing?.faces[index];
  const own = face?.colorIndicator ?? face?.colors;
  if (own?.length) return own;
  const mana = input.faceMana?.[index];
  if (mana !== undefined) return frameColors({ type: face?.typeLine ?? input.type, rules: '', mana, colors: [] });
  return frameColors({ ...input, mana: '' });
}

function adventureLayers(catalog: PackCatalog, spec: Spec, input: RecipeInput): Staged[] {
  const files = fileSet(catalog);
  const packs = framePacks(spec, spec.frames);
  const colors = faceColors(input, 1);
  if (colors.length === 0) return [];
  const letters = colors.length > 2 ? ['M'] : [...colors];
  const staged: Staged[] = [];
  const add = (letter: string, maskName: string) => {
    const frame = findFrame(catalog, spec, packs, letter, 'Frame');
    const mask = frame && maskByName(frame, maskName);
    if (frame && mask && files.has(mask.src)) staged.push({ rank: 4.5, layer: { file: frame.src, masks: [mask.src] } });
  };
  if (letters.length >= 2) add(letters[1], 'Rules (Left, Multicolor)');
  add(letters[0], 'Rules (Left)');
  return staged;
}

/** Split, aftermath and room: each half takes the frame of its own face. */
function halvesLayers(catalog: PackCatalog, spec: Spec, input: RecipeInput): Staged[] {
  const files = fileSet(catalog);
  const packs = framePacks(spec, spec.frames);
  const faces = input.printing?.faces ?? [];
  const faceProps = (index: number): FrameProps => {
    const face = faces[index];
    // Each half takes the colors of its own face; the card mana cost lists both halves.
    const colors = faceColors(input, index);
    return frameProps(colors, '', face?.typeLine ?? input.type, false, undefined);
  };
  const staged: Staged[] = [];
  if (spec.special === 'room') {
    const left = faceProps(0);
    const right = faceProps(1);
    const first = findFrame(catalog, spec, packs, left.frame, 'Frame');
    const second = findFrame(catalog, spec, packs, right.frame, 'Frame');
    if (first) staged.push({ rank: 2, layer: { file: first.src } });
    if (second) staged.push({ rank: 3, layer: { file: second.src, rightHalf: true } });
    return staged;
  }
  // Split cards put the first half at the bottom of the rotated frame; aftermath cards put it on top.
  const names: Array<[string, number]> = spec.layout === 'aftermath' ? [['Top Half', 0], ['Bottom Half', 1]] : [['Bottom Half', 0], ['Top Half', 1]];
  for (const [maskName, index] of names) {
    const props = faceProps(index);
    const frame = findFrame(catalog, spec, packs, props.frame, 'Frame');
    const mask = frame && maskByName(frame, maskName);
    if (frame && mask && files.has(mask.src)) staged.push({ rank: 2 + index, layer: { file: frame.src, masks: [mask.src] } });
    if (props.frameRight || props.rulesRight) {
      const right = findFrame(catalog, spec, packs, (props.frameRight ?? props.rulesRight)!, 'Frame');
      const rightMask = right && maskByName(right, maskName === 'Top Half' ? 'Top Right' : 'Bottom Left');
      if (right && mask && rightMask && files.has(rightMask.src)) {
        staged.push({ rank: 2.5 + index, layer: { file: right.src, masks: [mask.src, rightMask.src] } });
      }
    }
  }
  return staged;
}

function planarLayer(catalog: PackCatalog, spec: Spec, input: RecipeInput): Staged[] {
  const files = fileSet(catalog);
  const frames = catalog.packs[spec.pack].frames.filter((frame) => files.has(frame.src));
  const length = input.rules.length;
  const step = length >= 400 ? 1 : length >= 300 ? 2 : length >= 200 ? 3 : length >= 100 ? 4 : length >= 50 ? 5 : 6;
  const wanted = /Phenomenon/.test(input.type) ? 'Planar Frame (Phenomenon)' : `Planar Frame (${step})`;
  const frame = frames.find((item) => item.name === wanted) ?? frames[0];
  return frame ? [{ rank: 0, layer: { file: frame.src } }] : [];
}

function ptLayer(catalog: PackCatalog, spec: Spec, input: RecipeInput, props: FrameProps): Staged[] {
  if (!props.pt) return [];
  const packs = framePacks(spec, spec.frames);
  let frame: PackFrame | undefined;
  if (spec.devoid) {
    frame = catalog.packs[devoidFrames]?.frames.find((item) => item.name === 'Devoid Power/Toughness');
  }
  frame ??= findFrame(catalog, spec, packs, props.pt, 'PT');
  if (!frame || !fileSet(catalog).has(frame.src)) return [];
  return [{ rank: 8, layer: { file: frame.src, bounds: toBounds(frame.bounds) } }];
}

function crownLayers(catalog: PackCatalog, spec: Spec, input: RecipeInput, props: FrameProps): Staged[] {
  if (!spec.crowns || !/\bLegendary\b/.test(input.type) || !catalog.packs[spec.crowns]) return [];
  const files = fileSet(catalog);
  const plain = (letter: string) => (letter.length === 2 ? letter[0] : letter);
  const staged: Staged[] = [];
  const crownSpec: Spec = { ...spec, variant: undefined, tag: undefined };
  const pack = [spec.crowns];
  const left = findFrame(catalog, crownSpec, pack, plain(props.pinline), 'Crown');
  if (!left) return [];
  const cover = catalog.packs[spec.crowns].frames.find((frame) => /border cover/i.test(frame.name) && files.has(frame.src));
  if (cover && !spec.borderless) staged.push({ rank: 9, layer: { file: cover.src, bounds: toBounds(cover.bounds) } });
  staged.push({ rank: 10, layer: { file: left.src, bounds: toBounds(left.bounds) } });
  if (props.pinlineRight) {
    const right = findFrame(catalog, crownSpec, pack, plain(props.pinlineRight), 'Crown');
    if (right) staged.push({ rank: 10.1, layer: { file: right.src, bounds: toBounds(right.bounds), rightHalf: true } });
  }
  if (spec.nyx && spec.innerCrowns && catalog.packs[spec.innerCrowns]) {
    const inner = findFrame(catalog, crownSpec, [spec.innerCrowns], plain(props.pinline), 'Inner Crown');
    if (inner) staged.push({ rank: 11, layer: { file: inner.src, bounds: toBounds(inner.bounds) } });
    if (props.pinlineRight) {
      const innerRight = findFrame(catalog, crownSpec, [spec.innerCrowns], plain(props.pinlineRight), 'Inner Crown');
      if (innerRight) staged.push({ rank: 11.1, layer: { file: innerRight.src, bounds: toBounds(innerRight.bounds), rightHalf: true } });
    }
  }
  return staged;
}

function borderLayer(catalog: PackCatalog, spec: Spec, input: RecipeInput): Staged[] {
  const color = input.printing?.borderColor;
  const name = color === 'white' ? 'White Border' : color === 'silver' ? 'Silver Border' : color === 'gold' ? 'Gold Border' : undefined;
  if (!name) return [];
  const files = fileSet(catalog);
  const legendary = /\bLegendary\b/.test(input.type) && !!spec.crowns;
  for (const packName of [spec.pack, bordersPack]) {
    const frame = catalog.packs[packName]?.frames.find((item) => item.name === name && files.has(item.src));
    if (!frame) continue;
    const masks = (frame.masks ?? []).filter((mask) => files.has(mask.src));
    const mask = (legendary && masks.find((item) => item.name === 'Border (With Crown)'))
      || masks.find((item) => item.name === 'Border') || masks[0];
    return [{ rank: 12, layer: { file: frame.src, masks: mask ? [mask.src] : undefined } }];
  }
  return [];
}

function overlayLayers(catalog: PackCatalog, spec: Spec, input: RecipeInput, props: FrameProps): Staged[] {
  const staged: Staged[] = [];
  const files = fileSet(catalog);
  if (fullArtBasicPackNames.includes(spec.pack)) {
    const letter = frameColors(input)[0];
    const basicName = /Plains|Island|Swamp|Mountain|Forest/.exec(input.type)?.[0] ?? (input.name === 'Wastes' ? 'Waste' : undefined);
    const names = [
      `${letter ? colorNames[letter] : 'Colorless'} Mana Symbol`,
      ...(basicName ? [`${basicName} Symbol`] : []),
      'Land Symbol',
      'symbol',
    ];
    const pack = catalog.packs[spec.pack];
    const frame = names
      .map((name) => pack?.frames.find((item) => item.name === name && files.has(item.src)))
      .find((item) => item !== undefined);
    if (frame) staged.push({ rank: 8.9, layer: { file: frame.src, bounds: toBounds(frame.bounds) } });
  }
  if (isBasicLand(input.type) && input.printing?.frame === '2015' && spec.special === 'none' && spec.layout === 'normal'
    && (spec.pack === 'M15RegularNew' || spec.pack === 'M15Regular-1')) {
    const basic = /Plains|Island|Swamp|Mountain|Forest/.exec(input.type)?.[0] ?? (input.name === 'Wastes' ? 'Wastes' : undefined);
    if (basic) {
      for (const packName of basicWatermarkPacks) {
        const frame = catalog.packs[packName]?.frames.find((item) => item.name === `${basic} Watermark` && files.has(item.src));
        if (frame) {
          staged.push({ rank: 4.6, layer: { file: frame.src, bounds: toBounds(frame.bounds) } });
          break;
        }
      }
    }
  }
  if (input.printing?.frameEffects.includes('miracle') && catalog.packs[miraclePack]) {
    const frame = findFrame(catalog, { ...spec, variant: undefined, tag: undefined }, [miraclePack], props.frame, 'Miracle');
    if (frame) staged.push({ rank: 8.5, layer: { file: frame.src, bounds: toBounds(frame.bounds) } });
  }
  if (spec.icon) {
    const wanted = (item: PackFrame) => item.name === spec.icon && files.has(item.src);
    const frame = catalog.packs[spec.pack]?.frames.find(wanted) ?? catalog.packs[transformIconsPack]?.frames.find(wanted);
    if (frame) staged.push({ rank: 8.2, layer: { file: frame.src, bounds: toBounds(frame.bounds) } });
  }
  const printing = input.printing;
  const stamp = printing?.securityStamp;
  if (printing && stamp && ['oval', 'acorn', 'triangle'].includes(stamp) && printing.frame === '2015'
    && spec.special === 'none' && (spec.layout === 'normal' || spec.layout === 'planeswalker') && spec.tag === undefined) {
    const stampSpec: Spec = { ...spec, variant: undefined, tag: undefined };
    if (stamp === 'acorn') {
      const frame = catalog.packs[holoStampPacks.regular]?.frames.find((item) => item.name === 'Acorn Holo Stamp' && files.has(item.src));
      if (frame) staged.push({ rank: 8.8, layer: { file: frame.src, bounds: toBounds(frame.bounds) } });
    } else {
      const isUB = spec.pack.startsWith('UB');
      const packs = isUB ? [spec.pack] : [spec.layout === 'planeswalker' ? holoStampPacks.planeswalker : holoStampPacks.regular];
      const letter = input.type.includes('Land') ? 'L' : input.type.includes('Vehicle') ? 'V' : props.frame;
      const frame = findFrame(catalog, stampSpec, packs, letter, 'Holo Stamp')
        ?? (isUB ? catalog.packs[spec.pack]?.frames.find((item) => item.name === 'Gray Holo Stamp' && files.has(item.src)) : undefined);
      if (frame) staged.push({ rank: 8.8, layer: { file: frame.src, bounds: toBounds(frame.bounds) } });
    }
  }
  return staged;
}

function buildLayers(catalog: PackCatalog, spec: Spec, input: RecipeInput): { layers: FrameLayer[]; props: FrameProps } {
  const colors = frameColors(input);
  const hasPower = input.power !== '' || input.toughness !== '';
  let props = frameProps(colors, input.mana, input.type, hasPower, spec.style);
  if (spec.layout === 'planeswalker' || spec.layout === 'saga') props = { ...props, pt: hasPower ? props.pt : undefined };

  let staged: Staged[];
  if (spec.special === 'planar') staged = planarLayer(catalog, spec, input);
  else if (spec.special === 'split' || spec.special === 'room') staged = halvesLayers(catalog, spec, input);
  else if (spec.special === 'single') {
    const frame = catalog.packs[spec.pack].frames.find((item) => fileSet(catalog).has(item.src));
    staged = frame ? [{ rank: 0, layer: { file: frame.src } }] : [];
  } else {
    staged = roleLayers(catalog, spec, input, props, spec.frames);
    if (staged.length < 3) {
      const full = findFrame(catalog, spec, framePacks(spec, spec.frames), props.rules, 'Frame');
      staged = full ? [{ rank: 0, layer: { file: full.src } }] : [];
    }
    if (spec.special === 'adventure') staged.push(...adventureLayers(catalog, spec, input));
  }
  staged.push(...ptLayer(catalog, spec, input, props), ...overlayLayers(catalog, spec, input, props));
  if (spec.special === 'none' || spec.special === 'adventure') staged.push(...crownLayers(catalog, spec, input, props));
  staged.push(...borderLayer(catalog, spec, input));

  const files = fileSet(catalog);
  const layers = staged
    .map((item, index) => ({ ...item, index }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((item) => item.layer)
    .filter((layer) => files.has(layer.file) && (layer.masks ?? []).every((mask) => files.has(mask)));
  return { layers, props };
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

const isAlign = (value: unknown): value is TextAlign => value === 'left' || value === 'center' || value === 'right';
const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** Converts a cardconjurer text option to a TextBox in fractions; values above 1 are read as pixels of `canvas`. */
export function normalizeTextBox(option: PackTextOption, canvas: [number, number]): TextBox {
  const [width, height] = canvas;
  const fx = (value: unknown) => { const n = num(value); return Math.abs(n) > 1 ? n / width : n; };
  const fy = (value: unknown) => { const n = num(value); return Math.abs(n) > 1 ? n / height : n; };
  const size = fy(option.size) || 0.038;
  const box: TextBox = {
    x: fx(option.x), y: fy(option.y), w: fx(option.width), h: fy(option.height),
    font: typeof option.font === 'string' && option.font ? option.font : 'mplantin',
    size,
    color: typeof option.color === 'string' && option.color ? option.color : 'black',
    align: isAlign(option.align) ? option.align : 'left',
    centerVertically: option.noVerticalCenter ? false : true,
  };
  if (option.oneLine) box.oneLine = true;
  // A vertical title starts at the top of its box: the box is sized for the glyphs, and centering put the kanji below the panel.
  if (option.vertical === true) { box.vertical = true; box.centerVertically = false; }
  const shadowX = fx(option.shadowX);
  const shadowY = fy(option.shadowY);
  const shadowColor = typeof option.shadow === 'string' && option.shadow ? option.shadow : 'black';
  if (option.manaCost) {
    box.manaCost = { diameter: size * 0.78, spacing: fx(option.manaSpacing) };
    if (shadowX || shadowY) box.manaCost.shadow = { x: shadowX, y: shadowY };
    const placement = option.manaPlacement as { x?: unknown; y?: unknown } | undefined;
    if (placement && Array.isArray(placement.x) && Array.isArray(placement.y)) {
      box.manaCost.placement = { x: placement.x.map(fx), y: placement.y.map(fy) };
    }
    if (option.manaPrefix === 'f') box.manaCost.symbolPrefix = 'img/manaSymbols/future/f';
  } else if (shadowX || shadowY) {
    box.shadow = { x: shadowX, y: shadowY, color: shadowColor };
  }
  const outline = fy(option.outlineWidth);
  if (outline) box.outline = { width: outline, color: typeof option.outlineColor === 'string' && option.outlineColor ? option.outlineColor : 'black' };
  const rotation = num(option.rotation);
  if (rotation) box.rotation = rotation;
  return box;
}

function collectFonts(text: Record<string, TextBox>): string[] {
  const fonts = new Set<string>();
  for (const [key, box] of Object.entries(text)) {
    fonts.add(box.font);
    if (key === 'mana' || key === 'pt' || box.manaCost) continue;
    const italic = italicVariant(box.font);
    if (italic) fonts.add(italic);
  }
  return [...fonts];
}

// ---------------------------------------------------------------------------
// Recipe
// ---------------------------------------------------------------------------

function bottomInfoOf(pack: string): BottomInfoStyle {
  return bottomInfoByPack.find(([pattern]) => pattern.test(pack))?.[1] ?? 'm15';
}

const CARD_ASPECT = 672 / 936;
/** Art crop placement in card fractions; undefined when it matches the pack art box or the layout is landscape. */
export function artPlacement(art: Bounds, canvas: [number, number], frame: string | undefined, aspect: number): Bounds | undefined {
  if (canvas[0] > canvas[1] || !(aspect > 0)) return undefined;
  const box = (art.w * canvas[0]) / (art.h * canvas[1]);
  if (Math.abs(aspect / box - 1) < 0.04) return undefined;
  if (aspect > 1.5) return { x: 0, y: 0.113, w: 1, h: CARD_ASPECT / aspect };
  if (aspect < 1.2) {
    const w = frame === '2003' ? 0.76 : 0.8476;
    const x = frame === '2003' ? 0.12 : 0.0767;
    const y = frame === '2003' ? 0.119 : 0.1154;
    return { x, y, w, h: (w * CARD_ASPECT) / aspect };
  }
  return undefined;
}

/** Rebuilds the cardconjurer frame stack, text boxes and geometry for a card. */
export function selectRecipe(raw: RecipeInput, catalog: PackCatalog): Recipe {
  const input = withPreset(raw);
  const spec = resolveSpec(input, catalog);
  const version = versionOf(catalog, spec.pack);
  const canvas = (version?.canvas ?? DEFAULT_CANVAS) as [number, number];
  const { layers } = buildLayers(catalog, spec, input);
  const rightMask = version?.replacementMasks?.['Right Half'];
  if (rightMask) {
    for (const layer of layers) {
      if (!layer.rightHalf) continue;
      layer.rightHalf = undefined;
      layer.masks = [...(layer.masks ?? []), rightMask];
    }
  }

  const text: Record<string, TextBox> = {};
  for (const [key, option] of Object.entries(version?.text ?? {})) text[key] = normalizeTextBox(option, canvas);
  // cardconjurer leaves the Unfinity title left-aligned; the real cards center it.
  if (spec.pack === 'Unfinity' && text.title) text.title.align = 'center';

  const art = version?.art ?? { x: 0, y: 0, width: 1, height: 1 };
  const symbol = version?.setSymbol;
  const horizontal = (value: unknown): TextAlign => (isAlign(value) ? value : 'right');
  const vertical = (value: unknown): 'top' | 'center' | 'bottom' => (value === 'top' || value === 'bottom' ? value : 'center');
  return {
    pack: spec.pack,
    width: canvas[0],
    height: canvas[1],
    landscape: version?.landscape ?? canvas[0] > canvas[1],
    layers,
    art: { x: art.x, y: art.y, w: art.width, h: art.height },
    setSymbol: symbol ? {
      x: symbol.x, y: symbol.y, w: symbol.width, h: symbol.height,
      horizontal: horizontal(symbol.horizontal), vertical: vertical(symbol.vertical),
    } : undefined,
    text,
    layout: spec.layout,
    bottomInfo: bottomInfoOf(spec.pack),
    fonts: collectFonts(text),
  };
}
