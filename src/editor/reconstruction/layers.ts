import type { FrameLayer } from '../../shared/reconstruction/types.ts';

const rightHalfMask = 'img/frames/maskRightHalf.png';

/** Draws the frame stack bottom to top, each layer masked and faded as cardconjurer does. */
export async function drawLayers(
  ctx: CanvasRenderingContext2D,
  layers: FrameLayer[],
  load: (repoPath: string) => Promise<HTMLImageElement>
): Promise<void> {
  const paths = new Set<string>();
  for (const layer of layers) {
    paths.add(layer.file);
    for (const mask of layer.masks ?? []) paths.add(mask);
  }
  if (layers.some(layer => layer.rightHalf)) paths.add(rightHalfMask);

  const entries = await Promise.all([...paths].map(async path => [path, await load(path)] as const));
  const images = new Map<string, HTMLImageElement>(entries);

  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const scratch = document.createElement('canvas');
  scratch.width = W;
  scratch.height = H;
  const sctx = scratch.getContext('2d');
  if (!sctx) throw new Error('2D canvas context unavailable');

  for (const layer of layers) {
    sctx.clearRect(0, 0, W, H);
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;

    const b = layer.bounds ?? { x: 0, y: 0, w: 1, h: 1 };
    sctx.drawImage(
      images.get(layer.file)!,
      Math.round(b.x * W),
      Math.round(b.y * H),
      Math.round(b.w * W),
      Math.round(b.h * H)
    );

    const masks = [...(layer.masks ?? [])];
    if (layer.rightHalf) masks.push(rightHalfMask);
    for (const mask of masks) {
      sctx.globalCompositeOperation = 'destination-in';
      sctx.drawImage(images.get(mask)!, 0, 0, W, H);
    }

    const opacity = layer.opacity === undefined ? 1 : layer.opacity > 1 ? layer.opacity / 100 : layer.opacity;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = opacity;
    ctx.drawImage(scratch, 0, 0, W, H);
    ctx.restore();
  }
}
