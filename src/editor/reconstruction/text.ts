import type { TextBox, TextRun } from '../../shared/reconstruction/types.js';
import { boldVariant, italicVariant } from '../../shared/reconstruction/fonts.js';
import { drawSymbol } from '../mana-icons.js';
import { fontStack } from './fonts.js';

export type TextOptions = {
  icons: Map<string, HTMLImageElement>;
  /** Multipliers of the canvas width and height used as the base of the box fractions. */
  scaleX?: number;
  scaleY?: number;
  /** Only find the size that fits, without drawing. */
  measure?: boolean;
  /** Rectangle (fractions of the same canvas base as the box) that lines must not enter: lines overlapping it vertically wrap before its left edge. Ignored for rotated boxes. */
  avoid?: { x: number; y: number; w: number; h: number };
};

type Item =
  | { kind: 'word'; text: string; font: string; color?: string }
  | { kind: 'symbol'; symbol: string; diameter: number; spacing: number }
  | { kind: 'bar' };
type Line = { y: number; width: number; items: Array<{ x: number; item: Item }> };
type Layout = { lines: Line[]; height: number; fits: boolean };

// cardconjurer writeText constants
const baselineRatio = 0.7;
const symbolRatio = 0.78;
const symbolSpacing = 0.04;
const symbolCenter = 0.34;
const paragraphExtra = 0.35;
const centerBias = 0.15;
const endForms: Array<[RegExp, string]> = [[/f(?:\s|$)/g, ''], [/h(?:\s|$)/g, ''],
  [/m(?:\s|$)/g, ''], [/n(?:\s|$)/g, ''], [/k(?:\s|$)/g, '']];

function fontString(id: string, size: number, italic: boolean, bold: boolean) {
  let family = id;
  let style = '';
  if (italic) {
    const variant = italicVariant(family);
    if (variant) family = variant;
    else style += 'italic ';
  }
  if (bold) {
    const variant = boldVariant(family);
    if (variant) family = variant;
    else style += 'bold ';
  }
  return { font: `${style}${size}px ${fontStack(family)}`, family };
}

/** Key of a per-symbol image of a mana cost box in the icon map: path prefix plus the cardconjurer symbol code. */
export const symbolKey = (prefix: string, symbol: string) => prefix + symbol.toLowerCase().replace(/\//g, '');

let flavorBars: { dark?: HTMLImageElement; light?: HTMLImageElement } = {};
/** Preloaded cardconjurer flavor bar images (`img/manaSymbols/bar.png`, `whitebar.png`); the gradient is the fallback. */
export function setFlavorBars(images: typeof flavorBars) {
  flavorBars = images;
}
const isLight = (color: string) => /^(white|#fff(fff)?)$/i.test(color.trim());

/** Vertical boxes put every character on its own line. */
function stacked(runs: TextRun[]): TextRun[] {
  const out: TextRun[] = [];
  for (const run of runs) {
    if (run.kind !== 'text') { out.push(run); continue; }
    for (const char of run.text) {
      if (out.length) out.push({ kind: 'softNewline' });
      out.push({ ...run, text: char });
    }
  }
  return out;
}

export function drawTextBox(ctx: CanvasRenderingContext2D, sourceRuns: TextRun[], box: TextBox, options: TextOptions): { fits: boolean; size: number } {
  const runs = box.vertical ? stacked(sourceRuns) : sourceRuns;
  const canvasW = ctx.canvas.width * (options.scaleX ?? 1);
  const canvasH = ctx.canvas.height * (options.scaleY ?? 1);
  const boxX = box.x * canvasW, boxY = box.y * canvasH;
  const boxW = box.w * canvasW, boxH = box.h * canvasH;
  const manaCost = box.manaCost;
  if (manaCost?.placement) {
    // Symbols at fixed positions, as the Future frame lays out its cost down the left side.
    const size = manaCost.diameter * canvasH;
    runs.filter(run => run.kind === 'symbol').forEach((run, index) => {
      const x = manaCost.placement!.x[index], y = manaCost.placement!.y[index];
      if (x === undefined || y === undefined) return;
      const image = manaCost.symbolPrefix ? options.icons.get(symbolKey(manaCost.symbolPrefix, run.symbol)) : undefined;
      if (image) ctx.drawImage(image, x * canvasW, y * canvasH, size, size);
      else drawSymbol(ctx, options.icons, run.symbol, x * canvasW, y * canvasH, size, box.color);
    });
    return { fits: true, size: box.size };
  }
  const widths = new Map<string, number>();
  ctx.save();
  const measure = (font: string, text: string) => {
    const key = `${font}|${text}`;
    let width = widths.get(key);
    if (width === undefined) {
      ctx.font = font;
      width = ctx.measureText(text).width;
      widths.set(key, width);
    }
    return width;
  };

  const avoid = options.avoid && !box.rotation ? options.avoid : undefined;
  const limit = (lineY: number, size: number, offset: number) => {
    if (!avoid) return boxW;
    const ax = avoid.x * canvasW, ay = avoid.y * canvasH, ah = avoid.h * canvasH;
    const top = boxY + offset + lineY;
    if (top < ay + ah && top + size > ay && ax > boxX && ax < boxX + boxW) return ax - boxX;
    return boxW;
  };

  const layout = (size: number, offset: number): Layout | 'shrink' => {
    const lines: Line[] = [];
    let current: Line['items'] = [];
    let x = 0, startX = 0, y = 0;
    let italic = false, bold = false;
    const flush = (extra: number) => {
      lines.push({ y, width: x, items: current });
      current = [];
      x = startX;
      y += size + extra;
    };
    const put = (item: Item, width: number) => {
      current.push({ x, item });
      x += width;
    };
    const wordFont = (color?: string) => {
      const { font, family } = fontString(box.font, size, italic, bold);
      return { font, family, color };
    };
    for (const run of runs) {
      if (run.kind === 'newline') {
        if (box.oneLine) continue;
        startX = 0;
        flush(size * paragraphExtra);
      } else if (run.kind === 'softNewline') {
        if (!box.oneLine) flush(0);
      } else if (run.kind === 'flavorBar') {
        if (box.oneLine) continue;
        flush(0);
        x = 0;
        current.push({ x: 0, item: { kind: 'bar' } });
        flush(0);
      } else if (run.kind === 'symbol') {
        const diameter = manaCost ? manaCost.diameter * canvasH : size * symbolRatio;
        const spacing = size * symbolSpacing + (manaCost ? manaCost.spacing * canvasW : 0);
        if (!manaCost && !box.oneLine && x > startX && x + diameter + spacing * 2 >= limit(y, size, offset)) flush(0);
        current.push({ x: x + spacing, item: { kind: 'symbol', symbol: run.symbol, diameter, spacing } });
        x += diameter + spacing * 2;
      } else {
        if (manaCost) continue;
        const isBullet = run.kind === 'bullet';
        italic = isBullet ? italic : run.italic;
        bold = isBullet ? bold : run.bold;
        const pieces = isBullet ? ['•'] : run.text.split(/( )/).filter(Boolean);
        for (const piece of pieces) {
          const { font, family, color } = wordFont(isBullet ? undefined : run.color);
          let text = piece;
          if (family === 'belerenb') for (const [pattern, glyph] of endForms) text = text.replace(pattern, glyph);
          const width = measure(font, text);
          if (width + x >= limit(y, size, offset)) {
            if (box.oneLine && size > 1) return 'shrink';
            if (!box.oneLine) flush(0);
          }
          if (x !== startX || text !== ' ') {
            put({ kind: 'word', text, font, color }, width);
            if (isBullet) startX = x + measure(font, ' ');
          }
        }
      }
    }
    flush(0);
    return { lines, height: y, fits: box.oneLine || y <= boxH };
  };

  const place = (size: number): Layout | 'shrink' => {
    let result = layout(size, 0);
    if (avoid && box.centerVertically) {
      for (let pass = 0; pass < 3 && result !== 'shrink'; pass++) result = layout(size, (boxH - result.height + size * centerBias) / 2);
    }
    return result;
  };

  let size = box.size * canvasH;
  let result = place(size);
  while ((result === 'shrink' || !result.fits) && size > 1) {
    size -= 1;
    result = place(size);
  }
  const done = result === 'shrink' ? { lines: [], height: 0, fits: false } : result;
  if (options.measure) {
    ctx.restore();
    return { fits: done.fits, size: size / canvasH };
  }
  const verticalAdjust = box.centerVertically ? (boxH - done.height + size * centerBias) / 2 : 0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const shadow = manaCost?.shadow ? { ...manaCost.shadow, color: box.shadow?.color ?? 'black' } : box.shadow;
  if (shadow) {
    ctx.shadowColor = shadow.color;
    ctx.shadowOffsetX = shadow.x * canvasW;
    ctx.shadowOffsetY = shadow.y * canvasH;
  }
  const outline = box.outline ? box.outline.width * canvasH : 0;
  ctx.strokeStyle = box.outline?.color ?? 'black';
  ctx.lineWidth = outline;

  let originX = boxX, originY = boxY;
  if (box.rotation) {
    ctx.translate(boxX, boxY);
    ctx.rotate(Math.PI * box.rotation / 180);
    originX = 0;
    originY = 0;
  }
  for (const line of done.lines) {
    const align = box.align === 'center' ? (boxW - line.width) / 2 : box.align === 'right' ? boxW - line.width : 0;
    const top = originY + verticalAdjust + line.y;
    for (const { x, item } of line.items) {
      if (item.kind === 'word') {
        ctx.font = item.font;
        ctx.fillStyle = item.color ?? box.color;
        const px = originX + align + x, py = top + size * baselineRatio;
        if (outline >= 1) ctx.strokeText(item.text, px, py);
        ctx.fillText(item.text, px, py);
      } else if (item.kind === 'symbol') {
        const px = originX + align + x, py = top + size * symbolCenter - item.diameter / 2;
        if (outline > 0) {
          ctx.save();
          ctx.fillStyle = 'black';
          ctx.beginPath();
          ctx.arc(px + item.diameter / 2, py + item.diameter / 2, item.diameter / 2 + outline / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        drawSymbol(ctx, options.icons, item.symbol, px, py, item.diameter, box.color);
      } else {
        const width = boxW * 0.96;
        const barHeight = canvasH * 0.03;
        const left = originX + (boxW - width) / 2;
        const image = isLight(box.color) ? flavorBars.light ?? flavorBars.dark : flavorBars.dark;
        ctx.save();
        ctx.shadowColor = 'transparent';
        if (image) ctx.drawImage(image, left, top, width, barHeight);
        else {
          const barY = top + barHeight / 2;
          const gradient = ctx.createLinearGradient(left, 0, left + width, 0);
          gradient.addColorStop(0, 'rgba(0,0,0,0)');
          gradient.addColorStop(0.5, box.color);
          gradient.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = gradient;
          ctx.fillRect(left, barY - Math.max(1, canvasH * 0.0006), width, Math.max(1, canvasH * 0.0012));
        }
        ctx.restore();
      }
    }
  }
  ctx.restore();
  return { fits: done.fits, size: size / canvasH };
}
