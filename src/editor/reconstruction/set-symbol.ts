import type { Recipe } from '../../shared/reconstruction/types.ts';

/** Draws the set symbol inside its recipe bounds, scaled to fit and anchored as cardconjurer does. */
export function drawSetSymbol(ctx: CanvasRenderingContext2D, image: HTMLImageElement, bounds: Recipe['setSymbol']): void {
  if (!bounds) return;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const bw = bounds.w * W;
  const bh = bounds.h * H;
  const iw = image.naturalWidth || image.width;
  const ih = image.naturalHeight || image.height;
  if (!iw || !ih) return;

  const zoom = iw / ih > bw / bh ? bw / iw : bh / ih;
  const w = iw * zoom;
  const h = ih * zoom;
  let x = bounds.x * W;
  let y = bounds.y * H;

  if (bounds.horizontal === 'center') x -= w / 2;
  else if (bounds.horizontal === 'right') x -= w;

  if (bounds.vertical === 'center') y -= h / 2;
  else if (bounds.vertical === 'bottom') y -= h;

  ctx.drawImage(image, x, y, w, h);
}
