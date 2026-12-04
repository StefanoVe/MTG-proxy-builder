import type { BottomInfoStyle } from '../../shared/reconstruction/types.js';
import { fontStack } from './fonts.js';

export type BottomInfoData = {
  collectorNumber: string;
  rarity: string;
  setCode: string;
  lang: string;
  artist: string;
  /** text color; defaults per style: m15 white, eighth black, seventh white, old white */
  color?: 'white' | 'black';
  /** Future-shifted frame: the block is right-aligned and shifted left, as in cardconjurer's FutureRegular pack. */
  future?: boolean;
};

type Color = 'white' | 'black';
type Pen = { color: Color; outline?: number; shadow?: [number, number] };

const defaultColor: Record<Exclude<BottomInfoStyle, 'none'>, Color> = {
  m15: 'white',
  eighth: 'black',
  seventh: 'white',
  old: 'white',
};

export function bottomInfoFonts(style: BottomInfoStyle): string[] {
  switch (style) {
    case 'm15': return ['gothammedium', 'belerenbsc'];
    case 'eighth': return ['matrixb', 'mplantin'];
    case 'seventh':
    case 'old': return ['mplantin'];
    case 'none': return [];
  }
}

export function bottomInfoImages(style: BottomInfoStyle, color: Color): string[] {
  if (style !== 'eighth') return [];
  return [color === 'white' ? 'img/manaSymbols/whitebrush.svg' : 'img/manaSymbols/brush.svg'];
}

function fontValue(id: string, px: number): string {
  return `${px}px ${fontStack(id)}`;
}

/** Draws one run at a pixel baseline. Outline is stroked first; the shadow applies to white text only. */
function show(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  pen: Pen,
  W: number,
  H: number,
  align: CanvasTextAlign = 'left',
): void {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (pen.outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = pen.outline * H;
    ctx.strokeStyle = 'black';
    ctx.shadowColor = 'transparent';
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeText(text, x, y);
  }
  const shadow = pen.shadow && pen.color === 'white' ? pen.shadow : undefined;
  ctx.shadowColor = shadow ? 'black' : 'transparent';
  ctx.shadowOffsetX = shadow ? shadow[0] * W : 0;
  ctx.shadowOffsetY = shadow ? shadow[1] * H : 0;
  ctx.fillStyle = pen.color;
  ctx.fillText(text, x, y);
  ctx.shadowColor = 'transparent';
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function drawM15(ctx: CanvasRenderingContext2D, W: number, H: number, info: BottomInfoData): void {
  const size = 0.0171;
  const pen: Pen = { color: info.color ?? defaultColor.m15, outline: 0.003 };
  const font = fontValue('gothammedium', size * H);
  const x = 0.0647 * W;
  const number = info.collectorNumber.trim();
  const letter = info.rarity.trim().charAt(0).toUpperCase();
  const lead = letter ? `${letter} ` : '';

  const topY = (0.9377 + 0.7 * size) * H;
  ctx.font = font;
  ctx.letterSpacing = '0px';
  const leadWidth = lead ? ctx.measureText(lead).width : 0;
  if (lead) show(ctx, lead, x, topY, font, pen, W, H);
  if (number) {
    ctx.letterSpacing = '3px';
    show(ctx, number, x + leadWidth, topY, font, pen, W, H);
    ctx.letterSpacing = '0px';
  }

  const set = info.setCode.trim().toUpperCase();
  const lang = info.lang.trim().toUpperCase();
  const head = [set, lang].filter(Boolean).join(' • ');
  const bottom = head ? `${head}  ` : '';
  const bottomY = (0.9548 + 0.7 * size) * H;
  ctx.font = font;
  const bottomWidth = bottom ? ctx.measureText(bottom).width : 0;
  if (bottom) show(ctx, bottom, x, bottomY, font, pen, W, H);

  const artist = info.artist.trim();
  if (artist) {
    const glyph = '￮';
    const glyphFont = fontValue('belerenbsc', (size + 0.001) * H);
    const glyphX = x + bottomWidth;
    show(ctx, glyph, glyphX, bottomY - 0.0005 * H, glyphFont, pen, W, H);
    ctx.font = glyphFont;
    const glyphWidth = ctx.measureText(glyph).width;
    show(ctx, artist, glyphX + glyphWidth, bottomY, font, pen, W, H);
  }
}

function drawEighth(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  info: BottomInfoData,
  images?: Map<string, HTMLImageElement>,
): void {
  const color = info.color ?? defaultColor.eighth;
  const pen: Pen = { color };
  const x = (150 / 2010) * W;
  const artist = info.artist.trim();

  if (info.future) {
    const right = (0.094 + 0.8107 - 0.1667) * W;
    if (artist) {
      const size = 0.0248;
      const font = fontValue('matrixb', size * H);
      const pen: Pen = { color, shadow: [0.0007, 0.0005] };
      const image = images?.get(bottomInfoImages('eighth', color)[0]);
      if (image) {
        ctx.font = font;
        ctx.letterSpacing = '0px';
        const textWidth = ctx.measureText(artist).width;
        const side = 2.85 * 0.78 * size * H;
        const imageX = right - textWidth - 0.08 * size * H - side;
        const imageY = (1898 / 2100 + 0.34 * size) * H - side / 2;
        ctx.drawImage(image, imageX, imageY, side, side);
      }
      show(ctx, artist, right, (1898 / 2100 + 0.7 * size) * H, font, pen, W, H, 'right');
    }

    const number = info.collectorNumber.trim();
    if (number) {
      const size = 0.0153;
      show(ctx, number, right, (1954 / 2100 + 0.7 * size) * H,
        fontValue('mplantin', size * H), { color, shadow: [0.0007, 0.0005] }, W, H, 'right');
    }
    return;
  }

  if (artist) {
    const size = 0.0248;
    const boxY = 1938 / 2100;
    const font = fontValue('matrixb', size * H);
    const image = images?.get(bottomInfoImages('eighth', color)[0]);
    let artistX = x;
    if (image) {
      const side = 2.85 * 0.78 * size * H;
      const imageX = x + 0.04 * size * H;
      const imageY = (boxY + 0.34 * size) * H - side / 2;
      ctx.drawImage(image, imageX, imageY, side, side);
      artistX = imageX + side + 0.08 * size * H + 0.3 * size * H;
    }
    show(ctx, artist, artistX, (boxY + 0.7 * size) * H, font, pen, W, H);
  }

  const number = info.collectorNumber.trim();
  if (number) {
    const size = 0.0153;
    const font = fontValue('mplantin', size * H);
    ctx.font = font;
    ctx.letterSpacing = '0px';
    // The copyright text is not drawn; the number goes where it would end.
    const lead = ctx.measureText('™ & © 1993-2025 Wizards of the Coast, Inc. ').width;
    show(ctx, number, x + lead, (1958 / 2100 + 0.7 * size) * H, font, pen, W, H);
  }
}

function drawCentered(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  info: BottomInfoData,
  style: 'seventh' | 'old',
): void {
  const color = info.color ?? defaultColor[style];
  const centerX = (0.1 + 0.8 / 2) * W;
  const artist = info.artist.trim();

  if (artist) {
    const size = 0.0267;
    const boxY = style === 'seventh' ? 1908 / 2100 : 1872 / 2100;
    const label = style === 'seventh' ? 'Illus.' : 'Illus:';
    show(ctx, `${label} ${artist}`, centerX, (boxY + 0.7 * size) * H,
      fontValue('mplantin', size * H), { color, shadow: [0.0021, 0.0015] }, W, H, 'center');
  }

  const number = info.collectorNumber.trim();
  // Old packs have no copyright line. Seventh draws "\u2122 & \u00a9 2025 Wizards of the Coast, Inc. <number>" centered; only the number is placed.
  if (number && style === 'seventh') {
    const size = 0.0172;
    const font = fontValue('mplantin', size * H);
    ctx.font = font;
    ctx.letterSpacing = '0px';
    const lead = ctx.measureText('\u2122 & \u00a9 2025 Wizards of the Coast, Inc. ').width;
    const full = lead + ctx.measureText(number).width;
    show(ctx, number, centerX - full / 2 + lead, (1933 / 2100 + 0.7 * size) * H,
      font, { color, shadow: [0.0014, 0.001] }, W, H);
  }
}

export function drawBottomInfo(
  ctx: CanvasRenderingContext2D,
  style: BottomInfoStyle,
  info: BottomInfoData,
  images?: Map<string, HTMLImageElement>,
): void {
  if (style === 'none') return;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.save();
  if (style === 'm15') drawM15(ctx, W, H, info);
  else if (style === 'eighth') drawEighth(ctx, W, H, info, images);
  else drawCentered(ctx, W, H, info, style);
  ctx.restore();
}
