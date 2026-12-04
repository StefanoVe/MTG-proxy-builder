import type { Recipe, RecipeInput, TextBox } from '../../shared/reconstruction/types.js';
import {
  classLevels, faceStats, levelerBands, numberToRoman, pairFaces, planeswalkerAbilities,
  prototypeParts, sagaAbilityHeights, sagaChapters
} from '../../shared/reconstruction/layouts.js';
import type { FaceText } from '../../shared/reconstruction/layouts.js';
import { buildRulesText, parseCardText } from '../../shared/reconstruction/text-parse.js';
import { drawTextBox } from './text.js';
import { fontStack } from './fonts.js';

export type LayoutInput = RecipeInput & { faces?: FaceText[] };
export type LayoutHelpers = {
  icons: Map<string, HTMLImageElement>;
  load: (repoPath: string) => Promise<HTMLImageElement>;
};
type Result = { fits: boolean; handled: boolean };

const pwDir = 'img/frames/planeswalker/';
const twoFaceLayouts = ['split', 'aftermath', 'flip', 'adventure'];
const simpleLayouts = ['token', 'battle'];

// cardconjurer versionPlaneswalker.js: badge centers per [tall][count - 1][index]
const pwBadgeY = [
  [[0.7467], [0.6953, 0.822], [0.6639, 0.7467, 0.8362], [0.6505, 0.72, 0.7905, 0.861]],
  [[0.72], [0.6391, 0.801], [0.5986, 0.72, 0.8415], [0.5986, 0.6796, 0.7605, 0.8415]]
];

function runs(text: string) {
  return parseCardText(text, { autoReminderItalic: true });
}

function painter(ctx: CanvasRenderingContext2D, recipe: Recipe, helpers: LayoutHelpers) {
  let fits = true;
  const draw = (box: TextBox | undefined, text: string, avoid?: { x: number; y: number; w: number; h: number }) => {
    if (!box || !text) return;
    if (!drawTextBox(ctx, runs(text), box, { icons: helpers.icons, avoid }).fits) fits = false;
  };
  const put = (key: string, text: string) => draw(recipe.text[key], text);
  return { put, draw, result: () => fits };
}

type PwItem = { cost: string; text: string };
function pwItems(rules: string): PwItem[] {
  const parsed = planeswalkerAbilities(rules);
  const items: PwItem[] = [];
  if (parsed.static) items.push({ cost: '', text: parsed.static });
  items.push(...parsed.abilities);
  while (items.length > 4) {
    const last = items.pop() as PwItem;
    items[items.length - 1].text += '\n' + (last.cost ? `${last.cost}: ` : '') + last.text;
  }
  return items;
}

function pwGeometry(recipe: Recipe, items: PwItem[]) {
  const tall = /Tall|Compleated/i.test(recipe.pack) ? 1 : 0;
  const total = tall ? 0.3572 : 0.2915;
  const height = total / Math.max(items.length, 1);
  const first = recipe.text.ability0;
  return { tall, height, y0: first?.y ?? 0.6239, x: first?.x ?? 0.18, width: first?.w ?? 0.7467 };
}

function scratch(ctx: CanvasRenderingContext2D) {
  const canvas = document.createElement('canvas');
  canvas.width = ctx.canvas.width;
  canvas.height = ctx.canvas.height;
  return canvas;
}

/**
 * Drawn BEFORE the frame layers (after the art): planeswalker ability bars, as cardconjurer's
 * planeswalkerPreFrame canvas. Does nothing for other layouts.
 */
export async function drawLayoutUnderlay(
  ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, helpers: Pick<LayoutHelpers, 'load'>
): Promise<void> {
  if (recipe.layout !== 'planeswalker') return;
  const items = pwItems(input.rules);
  if (!items.length) return;
  const g = pwGeometry(recipe, items);
  const front = /Transform.*Front|TransformFront/i.test(recipe.pack);
  const maskPath = g.tall ? `${pwDir}tall/planeswalkerTallMaskRules.png`
    : front ? `${pwDir}transform/textFront.svg` : `${pwDir}text.svg`;
  const [odd, even, mask] = await Promise.all([
    helpers.load(`${pwDir}abilityLineOdd.png`), helpers.load(`${pwDir}abilityLineEven.png`), helpers.load(maskPath)
  ]);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const layer = scratch(ctx);
  const c = layer.getContext('2d') as CanvasRenderingContext2D;
  const x = 0.1167 * W, width = (front ? 0.8334 : 0.8094) * W, tr = 0.0048 * H;
  items.forEach((_, i) => {
    let y = (g.y0 + i * g.height) * H;
    let height = g.height * H;
    if (i === 0) { y -= 0.1 * H; height += 0.1 * H; } else if (i === items.length - 1) height += 0.5 * H;
    c.fillStyle = i % 2 === 0 ? 'white' : '#a4a4a4';
    c.globalAlpha = i % 2 === 0 ? 0.608 : 0.706;
    c.fillRect(x, y + tr, width, height - 2 * tr);
    c.globalAlpha = 1;
    c.drawImage(i % 2 === 0 ? odd : even, x, y + height - tr, width, 2 * tr);
  });
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(mask, 0, 0, W, H);
  ctx.drawImage(layer, 0, 0, W, H);
}

async function planeswalker(ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, h: LayoutHelpers) {
  const p = painter(ctx, recipe, h);
  p.put('mana', input.mana);
  p.put('title', input.name);
  p.put('type', input.type);
  const items = pwItems(input.rules);
  const g = pwGeometry(recipe, items);
  const [plus, minus, neutral] = await Promise.all([
    h.load(`${pwDir}planeswalkerPlus.png`), h.load(`${pwDir}planeswalkerMinus.png`), h.load(`${pwDir}planeswalkerNeutral.png`)
  ]);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.save();
  ctx.fillStyle = 'white';
  ctx.font = `${0.0286 * H}px ${fontStack('belerenbsc')}`;
  ctx.textAlign = 'center';
  // Every ability uses the pack size, reduced to what the most crowded bar needs, so the sizes stay consistent.
  const boxes = items.map((item, i) => {
    const base = recipe.text[`ability${i}`] ?? recipe.text.ability0;
    if (!base) return undefined;
    // A little air above and below keeps the text inside its bar.
    const y = g.y0 + (i + 0.04) * g.height, h = g.height * 0.92;
    return item.cost ? { ...base, y, h, x: g.x, w: g.width } : { ...base, y, h, x: g.x - 0.044, w: g.width + 0.044 };
  });
  const shared = Math.min(...boxes.flatMap((box, i) => box && items[i].text
    ? [drawTextBox(ctx, runs(items[i].text), box, { icons: h.icons, measure: true }).size] : []));
  items.forEach((item, i) => {
    const box = boxes[i];
    if (box) p.draw(Number.isFinite(shared) ? { ...box, size: shared } : box, item.text);
    if (!item.cost) return;
    const cy = (pwBadgeY[g.tall][items.length - 1][i]) * H;
    if (item.cost.includes('+')) {
      ctx.drawImage(plus, 0.0294 * W, cy - 0.0258 * H, 0.14 * W, 0.0724 * H);
      ctx.fillText(item.cost, 0.1027 * W, cy + 0.0172 * H);
    } else if (item.cost.includes('-')) {
      ctx.drawImage(minus, 0.028 * W, cy - 0.0153 * H, 0.1414 * W, 0.0705 * H);
      ctx.fillText(item.cost, 0.1027 * W, cy + 0.0181 * H);
    } else {
      ctx.drawImage(neutral, 0.028 * W, cy - 0.0153 * H, 0.1414 * W, 0.061 * H);
      ctx.fillText(item.cost, 0.1027 * W, cy + 0.0191 * H);
    }
  });
  ctx.restore();
  p.put('loyalty', input.loyalty);
  return p.result();
}

async function saga(ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, h: LayoutHelpers) {
  const p = painter(ctx, recipe, h);
  p.put('mana', input.mana);
  p.put('title', input.name);
  p.put('type', input.type);
  const parsed = sagaChapters(input.rules);
  if (parsed.reminder) p.put('reminder', `{i}${parsed.reminder}{/i}`);
  const chapters = parsed.chapters.slice(0, 4);
  const first = recipe.text.ability0;
  if (!first || !chapters.length) return p.result();
  const heights = sagaAbilityHeights(chapters.map(c => c.text), (recipe.text.type?.y ?? 0.8481) - first.y);
  const [chapter, divider] = await Promise.all([h.load('img/frames/saga/sagaChapter.png'), h.load('img/frames/saga/sagaDivider.png')]);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.save();
  ctx.fillStyle = 'black';
  ctx.font = `normal normal 550 ${0.0324 * H}px ${fontStack('plantinsemibold')}`;
  ctx.textAlign = 'center';
  let y = first.y;
  chapters.forEach((c, i) => {
    const base = recipe.text[`ability${i}`] ?? first;
    p.draw({ ...base, y, h: heights[i] }, c.text);
    ctx.drawImage(divider, 0.1 * W, (y - 0.0029 / 2) * H, 0.3947 * W, 0.0029 * H);
    const nx = (0.1 - 0.0614) * W, nw = 0.0787 * W, nh = 0.0629 * H;
    const ny = y * H + (heights[i] * H - nh) / 2;
    const count = c.numbers.length;
    c.numbers.forEach((n, j) => {
      const off = (j - (count - 1) / 2) * 0.0358 * H * 2;
      ctx.drawImage(chapter, nx, ny + off, nw, nh);
      ctx.fillText(numberToRoman(n), nx + 0.0394 * W, ny + 0.0429 * H + off);
    });
    y += heights[i];
  });
  ctx.restore();
  return p.result();
}

async function classLayout(ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, h: LayoutHelpers) {
  const p = painter(ctx, recipe, h);
  p.put('mana', input.mana);
  p.put('title', input.name);
  p.put('type', input.type);
  const parsed = classLevels(input.rules);
  const levels = parsed.levels.slice(0, 4);
  const header = await h.load('img/frames/class/header.png');
  const W = ctx.canvas.width, H = ctx.canvas.height;
  let y = recipe.text.level0c?.y ?? 0.1129;
  levels.forEach((lv, i) => {
    const c = recipe.text[`level${i}c`];
    const last = i === levels.length - 1;
    const height = i === 0 ? (last ? 0.8368 - y : 0.2096) : last ? Math.max(0.8368 - y, 0.05) : 0.2091;
    let text = lv.text;
    if (i === 0 && parsed.reminder) text = `{i}${parsed.reminder}{/i}{lns}{bar}{lns}${text}`;
    if (c) p.draw({ ...c, y, h: height }, text);
    if (i > 0) {
      const a = recipe.text[`level${i}a`], b = recipe.text[`level${i}b`];
      if (a) p.draw({ ...a, y: y - 0.0361 }, `${lv.cost}:`);
      if (b) p.draw({ ...b, y: y - 0.0361 }, `Level ${lv.level}`);
      ctx.drawImage(header, 0.5014 * W, (y - 0.0481) * H, 0.422 * W, 0.0481 * H);
    }
    y += (i === 0 ? 0.2096 : 0.2091) + 0.0481;
  });
  return p.result();
}

function leveler(ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, h: LayoutHelpers) {
  const p = painter(ctx, recipe, h);
  p.put('mana', input.mana);
  p.put('title', input.name);
  p.put('type', input.type);
  const parsed = levelerBands(input.rules, input.power, input.toughness);
  p.put('levelup', parsed.header);
  p.put('pt', parsed.basePT);
  parsed.bands.slice(0, 2).forEach((band, i) => {
    const n = i + 2;
    p.put(`rules${n}`, band.text);
    p.put(`pt${n}`, band.pt);
    const label = recipe.text[`level${n}`];
    if (!label) return;
    p.draw(label, 'LEVEL');
    // cardconjurer enlarges the range by 0.0162 of the card height
    p.draw({ ...label, y: label.y + label.size * 1.05, size: label.size + 0.0162 }, band.range);
  });
  return p.result();
}

function faces(ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, h: LayoutHelpers) {
  const p = painter(ctx, recipe, h);
  const fallback: FaceText = {
    name: input.name, mana: input.mana, type: input.type, rules: input.rules,
    flavor: input.flavor, power: input.power, toughness: input.toughness
  };
  const pair = pairFaces(input.faces, fallback);
  [pair.first, pair.second].forEach((face, i) => {
    if (!face) return;
    const s = i === 0 ? '' : '2';
    p.put(`mana${s}`, face.mana);
    p.put(`title${s}`, face.name);
    p.put(`type${s}`, face.type);
    p.put(`rules${s}`, buildRulesText(face.rules, face.flavor));
    p.put(`pt${s}`, faceStats(face));
  });
  return p.result();
}

function simple(ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, h: LayoutHelpers) {
  const p = painter(ctx, recipe, h);
  p.put('mana', input.mana);
  p.put('title', input.name);
  p.put('type', input.type);
  const d = recipe.text.defense;
  // The shield sticks out left of and above the defense box (cardconjurer leaves the overlap; the real card keeps text clear of it).
  const shield = recipe.layout === 'battle' && d ? { x: d.x - 0.022, y: d.y - 0.02, w: d.w + 0.05, h: d.h + 0.06 } : undefined;
  p.draw(recipe.text.rules, buildRulesText(input.rules, input.flavor), shield);
  p.put('pt', faceStats(input));
  p.put('defense', input.defense);
  return p.result();
}

function prototype(ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, h: LayoutHelpers) {
  const p = painter(ctx, recipe, h);
  const parts = prototypeParts(input.rules);
  p.put('mana', input.mana);
  p.put('title', input.name);
  p.put('type', input.type);
  p.put('pt', faceStats(input));
  p.put('prototype', `Prototype ${parts.reminder ? `{i}${parts.reminder}{/i}` : ''}`);
  p.put('mana2', parts.cost);
  p.put('pt2', parts.pt);
  p.put('rules2', buildRulesText(parts.rules, input.flavor));
  return p.result();
}

function mutate(ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, h: LayoutHelpers) {
  const p = painter(ctx, recipe, h);
  p.put('mana', input.mana);
  p.put('title', input.name);
  p.put('type', input.type);
  p.put('pt', faceStats(input));
  const lines = input.rules.split('\n');
  const at = lines.findIndex(line => /^Mutate\b/.test(line.trim()));
  if (at < 0) {
    p.put('rules2', buildRulesText(input.rules, input.flavor));
  } else {
    p.put('mutate', lines[at].trim());
    p.put('rules2', buildRulesText(lines.filter((_, i) => i !== at).join('\n'), input.flavor));
  }
  return p.result();
}

/** Draws the text of non-normal layouts. `normal` (and layouts without special handling) return handled: false. */
export async function drawSpecialLayout(
  ctx: CanvasRenderingContext2D, recipe: Recipe, input: LayoutInput, helpers: LayoutHelpers
): Promise<Result> {
  const layout = recipe.layout;
  let fits: boolean;
  if (layout === 'planeswalker') fits = await planeswalker(ctx, recipe, input, helpers);
  else if (layout === 'saga') fits = await saga(ctx, recipe, input, helpers);
  else if (layout === 'class') fits = await classLayout(ctx, recipe, input, helpers);
  else if (layout === 'leveler') fits = leveler(ctx, recipe, input, helpers);
  else if (twoFaceLayouts.includes(layout)) fits = faces(ctx, recipe, input, helpers);
  else if (layout === 'prototype') fits = prototype(ctx, recipe, input, helpers);
  else if (layout === 'mutate') fits = mutate(ctx, recipe, input, helpers);
  else if (simpleLayouts.includes(layout)) fits = simple(ctx, recipe, input, helpers);
  else return { fits: true, handled: false };
  return { fits, handled: true };
}
