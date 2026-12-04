import type { MessageKey } from '../../shared/i18n.js';
import type { Card, Rect } from '../../shared/model.js';
import { ccURL } from '../../shared/reconstruction/source.js';
import { artPlacement, frameColors, frameProps } from '../../shared/reconstruction/select.js';
import { fullArtBasicPackNames } from '../../shared/reconstruction/pack-table.js';
import { setSymbolPath } from '../../shared/reconstruction/set-symbol.js';
import { buildRulesText, parseCardText } from '../../shared/reconstruction/text-parse.js';
import type { FrameLayer, Recipe, TextBox } from '../../shared/reconstruction/types.js';
import { pixels } from '../../shared/print.js';
import { cardZones } from '../card-zones.js';
import { manaIcons } from '../mana-icons.js';
import { bottomInfoFonts, bottomInfoImages, drawArtistInZone, drawBottomInfo } from './bottom-info.js';
import { ensureFonts } from './fonts.js';
import { placeBox, turnOf, zoneToWork } from '../../shared/reconstruction/orientation.js';
import type { Turn } from '../../shared/reconstruction/orientation.js';
import { drawLayers } from './layers.js';
import { drawLayoutUnderlay, drawSpecialLayout } from './layouts.js';
import { cardRecipe, recipeFaces, recipeInput } from './recipe.js';
import { drawSetSymbol } from './set-symbol.js';
import { drawTextBox, setFlavorBars, symbolKey } from './text.js';

export type ReconstructDeps = {
  loadAsset: (id: string) => Promise<HTMLImageElement>;
  artwork: (ctx: CanvasRenderingContext2D, image: HTMLImageElement, rect: Rect, crop: Card['crop']) => void;
};

const basicKanji: Record<string, string> = { Plains: '平地', Island: '島', Swamp: '沼', Mountain: '山', Forest: '森' };

const basicReminder =/^\s*\(\{T\}: Add \{[WUBRGC]\}\.\)\s*$/;

const ccCache = new Map<string, Promise<HTMLImageElement>>();

/** Loads a cardconjurer repository file through the app protocol; the main process downloads and caches it. */
export function loadCcImage(path: string): Promise<HTMLImageElement> {
  const cached = ccCache.get(path);
  if (cached) return cached;
  if (ccCache.size >= 48) ccCache.delete(ccCache.keys().next().value!);
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = ccURL(path);
  const loaded = image.decode().then(() => image).catch(() => {
    ccCache.delete(path);
    throw new Error(`Could not load ${path}`);
  });
  ccCache.set(path, loaded);
  return loaded;
}

/** Loads the per-symbol images of mana cost boxes that use their own symbol set into the icon map. */
async function loadCostSymbols(recipe: Recipe, mana: string, icons: Map<string, HTMLImageElement>) {
  const prefix = recipe.text.mana?.manaCost?.symbolPrefix;
  if (!prefix) return;
  await Promise.all([...mana.matchAll(/\{([^{}]+)\}/g)].map(async ([, token]) => {
    const code = token.toLowerCase().split('/');
    for (const name of [code.join(''), code.reverse().join('')]) {
      const image = await attempt(loadCcImage(`${prefix}${name}.png`));
      if (image) { icons.set(symbolKey(prefix, token), image); return; }
    }
  }));
}

const attempt = <T>(promise: Promise<T>) => promise.catch(() => undefined);

/** Drops layers whose images are missing; fails only when nothing of the frame could be loaded. */
async function usableLayers(layers: FrameLayer[]): Promise<FrameLayer[]> {
  const kept = await Promise.all(layers.map(async layer => {
    const files = [layer.file, ...(layer.masks ?? [])];
    const loaded = await Promise.all(files.map(file => attempt(loadCcImage(file))));
    return loaded.every(Boolean) ? layer : undefined;
  }));
  const result = kept.filter((layer): layer is FrameLayer => !!layer);
  if (layers.length && !result.length) throw new Error('No frame image could be loaded');
  return result;
}

const sizeAreas: Array<[keyof NonNullable<Card['textStyleOverrides']>, string[]]> = [
  ['title', ['title']], ['type', ['type']], ['rules', ['rules']], ['stats', ['pt', 'loyalty', 'defense']]
];
const zoneKeys: Array<['title' | 'type' | 'rules' | 'stats', string[]]> = [
  ['title', ['title']], ['type', ['type']], ['rules', ['rules']], ['stats', ['pt', 'loyalty', 'defense']]
];

/** Applies the zone, size and alignment overrides of a card to a copy of the recipe text boxes. */
function adjusted(recipe: Recipe, card: Card, scale: number, turn: Turn): Recipe {
  const text: Record<string, TextBox> = { ...recipe.text };
  for (const [zone, keys] of zoneKeys) {
    const rect = card.zoneOverrides?.[zone];
    if (rect) for (const key of keys) if (text[key]) text[key] = placeBox(recipe, text[key], rect, turn);
  }
  for (const [area, keys] of sizeAreas) {
    const size = card.textStyleOverrides?.[area]?.size;
    const align = card.textAlignOverrides?.[area];
    for (const key of keys) {
      if (!text[key]) continue;
      text[key] = { ...text[key], ...(size && { size: size * scale / pixels.height }), ...(align && { align }) };
    }
  }
  return { ...recipe, text };
}

function borderInk(card: Card, style: Recipe['bottomInfo']): 'white' | 'black' {
  if (style === 'eighth') {
    // cardconjurer's 8th bottom info sits on the frame: white only on Black, Land and Colorless frames.
    const input = recipeInput(card);
    const frame = frameProps(frameColors(input), input.mana, input.type, !!(input.power || input.toughness)).frame;
    return frame === 'B' || frame === 'C' || frame.endsWith('L') ? 'white' : 'black';
  }
  const border = card.source.printing?.borderColor;
  return border === 'white' || border === 'silver' ? 'black' : 'white';
}

/**
 * Draws the original frame of a card from the cardconjurer files, with the edited card text on top.
 * Rejects when fonts or the frame cannot be downloaded, so the caller can fall back to the scan.
 */
export async function reconstruct(ctx: CanvasRenderingContext2D, card: Card, deps: ReconstructDeps): Promise<{ warning?: MessageKey }> {
  const recipe = cardRecipe(card);
  const out = ctx.canvas;
  const rotate = recipe.landscape !== out.width > out.height;
  const work = rotate ? document.createElement('canvas') : out;
  if (rotate) { work.width = out.height; work.height = out.width; }
  const wctx = rotate ? work.getContext('2d')! : ctx;
  const { width, height } = work;
  const result = await draw(wctx, work, recipe, card, deps, turnOf(recipe, out.width > out.height));
  if (rotate) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.save();
    if (recipe.landscape) { ctx.translate(0, out.height); ctx.rotate(-Math.PI / 2); }
    else { ctx.translate(out.width, 0); ctx.rotate(Math.PI / 2); }
    ctx.drawImage(work, 0, 0, width, height);
    ctx.restore();
  }
  return result;
}

/**
 * A part of an image turned a quarter counter-clockwise. Split cards are built on a portrait canvas that is turned
 * clockwise at the end, so their art must be turned the other way to end up upright.
 */
function turned(image: HTMLImageElement, sx: number, sy: number, sw: number, sh: number): HTMLImageElement {
  const canvas = document.createElement('canvas');
  canvas.width = sh;
  canvas.height = sw;
  const context = canvas.getContext('2d')!;
  context.translate(0, sw);
  context.rotate(-Math.PI / 2);
  context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas as unknown as HTMLImageElement;
}

/** A part of an image turned a quarter clockwise, for the second half of an aftermath card. */
function turnedClockwise(image: HTMLImageElement, sx: number, sy: number, sw: number, sh: number): HTMLImageElement {
  const canvas = document.createElement('canvas');
  canvas.width = sh;
  canvas.height = sw;
  const context = canvas.getContext('2d')!;
  context.translate(sh, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas as unknown as HTMLImageElement;
}

/** A part of an image copied upright. */
function cropOf(image: HTMLImageElement, sx: number, sy: number, sw: number, sh: number): HTMLImageElement {
  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  canvas.getContext('2d')!.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas as unknown as HTMLImageElement;
}

/** First and second illustration of a split card art: side by side or stacked when the image holds both, else the whole image twice. */
function splitArt(image: HTMLImageElement): [HTMLImageElement, HTMLImageElement] {
  const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
  if (width / height > 2.3) {
    const half = Math.floor(width / 2);
    return [turned(image, 0, 0, half, height), turned(image, half, 0, half, height)];
  }
  if (height / width > 1.2) {
    const half = Math.floor(height / 2);
    return [turned(image, 0, 0, width, half), turned(image, 0, half, width, half)];
  }
  const whole = turned(image, 0, 0, width, height);
  return [whole, whole];
}

async function draw(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, base: Recipe, card: Card, deps: ReconstructDeps, turn: Turn) {
  const W = canvas.width, H = canvas.height;
  const hidden = new Set(card.hiddenZones ?? []);
  const scale = H / (W > H ? pixels.width : pixels.height);
  const recipe = adjusted(base, card, scale, turn);
  const faces = recipeFaces(card)?.map(face => ({
    ...face,
    ...(hidden.has('title') && { name: '', mana: '' }),
    ...(hidden.has('type') && { type: '' }),
    ...(hidden.has('rules') && { rules: '', flavor: '' }),
    ...(hidden.has('stats') && { power: '', toughness: '' })
  }));
  const full = recipeInput(card);
  const input = {
    ...full,
    ...(hidden.has('title') && { name: '', mana: '' }),
    ...(hidden.has('type') && { type: '' }),
    ...(hidden.has('rules') && { rules: '', flavor: '' }),
    ...(hidden.has('stats') && { power: '', toughness: '', loyalty: '', defense: '' })
  };
  // The credit sits in the bottom info block of each frame; once the user moves or restyles it, it is drawn on its own.
  const placedArtist = !!(card.zoneOverrides?.artist || card.textAlignOverrides?.artist || card.textStyleOverrides?.artist);
  const printing = card.source.printing;
  const info = {
    collectorNumber: printing?.collectorNumber ?? card.source.number,
    rarity: printing?.rarity ?? card.source.details?.rarity ?? 'common',
    setCode: printing?.setCode ?? card.source.set,
    lang: printing?.lang ?? card.source.details?.lang ?? 'en',
    artist: hidden.has('artist') || placedArtist ? '' : card.fields.artist,
    color: borderInk(card, recipe.bottomInfo),
    future: recipe.pack === 'FutureRegular'
  };
  const style = recipe.bottomInfo;

  const artId = card.art ?? card.source.images.art;
  // Full-art and borderless printings: the art_crop does not hold the whole art, so the printed scan is the underlay.
  const originalArt = !card.art || card.art === card.source.images.art;
  // A forced preset ignores the look of the printing, so its scan and art placement do not apply.
  const own = card.frame.kind === 'engine-preset' ? undefined : printing;
  const wholeArt = !!own && (own.fullArt || own.borderColor === 'borderless' || own.frameEffects.includes('extendedart'));
  const scanId = wholeArt && originalArt && !card.zoneOverrides?.art && !(card.frame.kind === 'printing' && card.frame.artZone) && !hidden.has('art') && W <= H
    ? card.source.images.front : undefined;
  const symbolPath = recipe.setSymbol && info.setCode ? setSymbolPath(info.setCode, info.rarity) : '';
  const [, layers, art, icons, symbol, barDark, barLight, bottomImages, scan] = await Promise.all([
    ensureFonts([...recipe.fonts, ...(recipe.layout === 'saga' ? ['plantinsemibold'] : []), ...bottomInfoFonts(style)]),
    usableLayers(recipe.layers),
    artId && !hidden.has('art') ? attempt(deps.loadAsset(artId)) : undefined,
    manaIcons(input.mana, [input.rules, ...(faces ?? []).flatMap(face => [face.mana, face.rules])].join('\n')),
    symbolPath ? attempt(loadCcImage(symbolPath)) : undefined,
    attempt(loadCcImage('img/manaSymbols/bar.png')),
    attempt(loadCcImage('img/manaSymbols/whitebar.png')),
    Promise.all(bottomInfoImages(style, info.color).map(async path => [path, await attempt(loadCcImage(path))] as const)),
    scanId ? attempt(deps.loadAsset(scanId)) : undefined
  ]);
  setFlavorBars({ dark: barDark, light: barLight });
  await loadCostSymbols(recipe, input.mana, icons);

  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  if (art || scan) {
    const zone = zoneToWork(cardZones(card).art, turn);
    const place = (image: HTMLImageElement, dy: number) => deps.artwork(ctx, image, { x: zone.x / 100 * W, y: (zone.y / 100 + dy) * H, w: zone.w / 100 * W, h: zone.h / 100 * H }, card.crop);
    const { title, title2 } = recipe.text;
    if (art && recipe.layout === 'split' && title && title2) {
      // cardconjurer has a single art box, on the second half (top of the portrait canvas); the first half takes
      // the same box one half lower. The art of a split card holds both illustrations, first half first.
      const [first, second] = card.art && card.art !== card.source.images.art ? (w => [w, w] as const)(turned(art, 0, 0, art.naturalWidth || art.width, art.naturalHeight || art.height)) : splitArt(art);
      place(second, 0);
      place(first, title.y - title2.y);
    } else if (art && recipe.layout === 'aftermath') {
      // the first half takes the art box at the top of the portrait canvas; the second half sits lower right, turned clockwise.
      // When the art holds both illustrations side by side, the left is the first half and the right the second.
      const width = art.naturalWidth || art.width, height = art.naturalHeight || art.height;
      const both = !(card.art && card.art !== card.source.images.art) && width / height > 2.3;
      const half = Math.floor(width / 2);
      const firstImage = both ? cropOf(art, 0, 0, half, height) : art;
      const secondImage = turnedClockwise(art, both ? half : 0, 0, both ? width - half : width, height);
      place(firstImage, 0);
      deps.artwork(ctx, secondImage, { x: 0.55 * W, y: 0.561 * H, w: 0.286 * W, h: 0.352 * H }, card.crop);
    } else {
      const zoneOverridden = !!card.zoneOverrides?.art || (card.frame.kind === 'printing' && !!card.frame.artZone);
      const original = !card.art || card.art === card.source.images.art;
      // the scan of a full-art basic land is the whole art
      const basicFull = !!scan && !!printing?.fullArt && /\bBasic\b/.test(input.type);
      if (scan && basicFull) ctx.drawImage(scan, 0, 0, W, H);
      else if (scan) {
        // the printed text of the scan would show through the translucent text boxes, so only the part above the type line is kept
        if (art) {
          ctx.save();
          ctx.filter = `blur(${Math.round(W / 50)}px)`;
          place(art, 0);
          ctx.restore();
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, Math.max(0.3, (recipe.text.type?.y ?? 0.62) - 0.01) * H);
        ctx.clip();
        ctx.drawImage(scan, 0, 0, W, H);
        ctx.restore();
      }
      if (art && !basicFull) {
        const aspect = (art.naturalWidth || art.width) / Math.max(1, art.naturalHeight || art.height);
        const spot = !zoneOverridden && original ? artPlacement(recipe.art, [recipe.width, recipe.height], own?.frame, aspect) : undefined;
        const inside = spot && spot.x >= zone.x / 100 - 0.02 && spot.y >= zone.y / 100 - 0.03
          && spot.x + spot.w <= (zone.x + zone.w) / 100 + 0.02 && spot.y + spot.h <= (zone.y + zone.h) / 100 + 0.03;
        if (spot && inside) {
          // backdrop: blurred cover fit of the whole zone, so the parts of the zone the crop does not reach are not black
          if (!scan) {
            ctx.save();
            ctx.filter = `blur(${Math.round(W / 50)}px)`;
            place(art, 0);
            ctx.restore();
          }
          deps.artwork(ctx, art, { x: spot.x * W, y: spot.y * H, w: spot.w * W, h: spot.h * H }, card.crop);
        } else place(art, 0);
      }
    }
  }
  // Translucent bars of full-art basics would show the scan's printed text: repaint those rects with a blurred scan.
  if (scan && fullArtBasicPackNames.includes(recipe.pack)) {
    const bands = [recipe.text.title, recipe.text.type, recipe.text.typeright, { x: 0, y: 0.925, w: 1, h: 0.075 }];
    const pad = 0.015 * H;
    for (const band of bands) {
      if (!band || !(band.w > 0 && band.h > 0)) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(band.x * W - pad, band.y * H - pad, band.w * W + 2 * pad, band.h * H + 2 * pad);
      ctx.clip();
      ctx.filter = `blur(${Math.round(0.012 * H)}px)`;
      ctx.drawImage(scan, 0, 0, W, H);
      ctx.restore();
    }
  }
  const load =(path: string) => loadCcImage(path);
  await attempt(drawLayoutUnderlay(ctx, recipe, input, { load }));
  await drawLayers(ctx, layers, load);
  if (symbol) drawSetSymbol(ctx, symbol, recipe.setSymbol);

  const { type: typeBox } = recipe.text;
  const setBounds = recipe.setSymbol;
  if (symbol && setBounds && typeBox && !card.zoneOverrides?.type) {
    // Keep the type line off the set symbol, which cardconjurer draws over the end of its box.
    const high = (symbol.naturalWidth || symbol.width) / Math.max(1, symbol.naturalHeight || symbol.height);
    const width = Math.min(setBounds.w, high * setBounds.h * H / W);
    const left = setBounds.x - (setBounds.horizontal === 'right' ? width : setBounds.horizontal === 'center' ? width / 2 : 0);
    const top = setBounds.y - (setBounds.vertical === 'center' ? setBounds.h / 2 : setBounds.vertical === 'bottom' ? setBounds.h : 0);
    if (top < typeBox.y + typeBox.h && top + setBounds.h > typeBox.y && left > typeBox.x && left < typeBox.x + typeBox.w)
      recipe.text = { ...recipe.text, type: { ...typeBox, w: left - 0.01 - typeBox.x } };
  }

  const runs = (text: string) => parseCardText(text, { autoReminderItalic: true });
  let fits = true;
  const put = (key: string, text: string, box = recipe.text[key]) => {
    if (box && (box.manaCost?.placement || box.w > 0 && box.h > 0) && text && !drawTextBox(ctx, runs(text), box, { icons }).fits) fits = false;
  };
  const special = await drawSpecialLayout(ctx, recipe, { ...input, faces }, { icons, load });
  if (special.handled) fits = special.fits;
  else {
    put('mana', input.mana);
    // The Kamigawa basic lands print the basic type as a kanji in their title panel.
    const kanji = input.name ? basicKanji[/Plains|Island|Swamp|Mountain|Forest/.exec(input.type)?.[0] ?? ''] : undefined;
    put('title', recipe.pack === 'NeoBasics' ? kanji ?? '' : input.name);
    if (recipe.text.typeright) {
      // the type box of a basic frame holds the subtype on the right: "Basic Land - Forest" is split at the separator
      const sep = /\s+[—-]\s+/.exec(input.type);
      put('type', sep ? input.type.slice(0, sep.index) : input.type);
      put('typeright', sep ? input.type.slice(sep.index + sep[0].length) : '');
    } else put('type', input.type);
    const { rules: rulesBox, pt: ptBox } = recipe.text;
    // real basic lands print no reminder text
    const reminderOnly = /\bBasic\b/.test(input.type) && /\bLand\b/.test(input.type) && basicReminder.test(input.rules);
    const rulesText = buildRulesText(reminderOnly ? '' : input.rules, input.flavor);
    // The rules box of most frames runs under the stats box. Text that would reach it shrinks to stay above it.
    const capped = rulesBox && ptBox && (input.power || input.toughness) && !card.zoneOverrides?.rules && rulesText
      && rulesBox.y < ptBox.y && rulesBox.y + rulesBox.h > ptBox.y && rulesBox.x < ptBox.x + ptBox.w && rulesBox.x + rulesBox.w > ptBox.x
      ? { ...rulesBox, h: ptBox.y - rulesBox.y } : undefined;
    const measure = (box: TextBox) => drawTextBox(ctx, runs(rulesText), box, { icons, measure: true }).size;
    put('rules', rulesText, capped && measure(capped) < measure(rulesBox) ? capped : rulesBox);
    if (input.power || input.toughness) put('pt', `${input.power}/${input.toughness}`);
    put('loyalty', input.loyalty);
    put('defense', input.defense);
  }
  drawBottomInfo(ctx, style, info, new Map(bottomImages.filter((entry): entry is [string, HTMLImageElement] => !!entry[1])));
  if (placedArtist && !hidden.has('artist')) {
    const zone = zoneToWork(cardZones(card).artist, turn);
    const size = card.textStyleOverrides?.artist?.size;
    drawArtistInZone(ctx, style, recipe.pack === 'FutureRegular', card.fields.artist, { x: zone.x / 100 * W, y: zone.y / 100 * H, w: zone.w / 100 * W, h: zone.h / 100 * H },
      { color: info.color, align: card.textAlignOverrides?.artist, size: size && size * scale, turn: turn === 'cw' ? -90 : turn === 'ccw' ? 90 : undefined });
  }
  ctx.restore();
  return fits ? {} : { warning: 'textOverflow' as const };
}
