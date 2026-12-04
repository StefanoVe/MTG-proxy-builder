import type { Recipe, TextBox } from './types.js';

/** Frame zones in percent, as stored in `zoneOverrides`. */
export type Rect = { x: number; y: number; w: number; h: number };
/** How the work canvas of a recipe is turned to reach the displayed card: split cards are built portrait and shown landscape. */
export type Turn = 'cw' | 'ccw' | undefined;

export function turnOf(recipe: Recipe, displayLandscape: boolean): Turn {
  if (recipe.landscape === displayLandscape) return undefined;
  return recipe.landscape ? 'ccw' : 'cw';
}

/** Height over width of the work canvas; the card canvas is 744 x 1039 (`pixels` in shared/print). */
const aspect = (recipe: Recipe) => recipe.landscape ? 744 / 1039 : 1039 / 744;

const toDisplay = (r: Rect, turn: Turn): Rect =>
  turn === 'cw' ? { x: 100 - r.y - r.h, y: r.x, w: r.h, h: r.w }
    : turn === 'ccw' ? { x: r.y, y: 100 - r.x - r.w, w: r.h, h: r.w } : r;
const toWork = (r: Rect, turn: Turn): Rect =>
  turn === 'cw' ? { x: r.y, y: 100 - r.x - r.w, w: r.h, h: r.w }
    : turn === 'ccw' ? { x: 100 - r.y - r.h, y: r.x, w: r.h, h: r.w } : r;

/** Area a text box covers on the work canvas, in percent; a rotated box hangs from its origin. */
function footprint(box: Rect & { rotation?: number }, k: number): Rect {
  const w = box.w, h = box.h;
  switch (box.rotation) {
    case -90: return { x: box.x, y: box.y - w / k, w: h * k, h: w / k };
    case 90: return { x: box.x - h * k, y: box.y, w: h * k, h: w / k };
    case 180: return { x: box.x - w, y: box.y - h, w, h };
    default: return box;
  }
}
function fromFootprint(area: Rect, rotation: number | undefined, k: number): Rect {
  switch (rotation) {
    case -90: return { x: area.x, y: area.y + area.h, w: area.h * k, h: area.w / k };
    case 90: return { x: area.x + area.w, y: area.y, w: area.h * k, h: area.w / k };
    case 180: return { x: area.x + area.w, y: area.y + area.h, w: area.w, h: area.h };
    default: return area;
  }
}

/** A text box of the recipe (fractions of the work canvas) as a zone of the displayed card, in percent. */
export function boxToDisplay(recipe: Recipe, box: TextBox, turn: Turn): Rect {
  const k = aspect(recipe);
  const area = footprint({ x: box.x * 100, y: box.y * 100, w: box.w * 100, h: box.h * 100, rotation: box.rotation }, k);
  return toDisplay(area, turn);
}
export function artToDisplay(art: Rect, turn: Turn): Rect {
  return toDisplay({ x: art.x * 100, y: art.y * 100, w: art.w * 100, h: art.h * 100 }, turn);
}

/** A zone of the work canvas, in percent, as a zone of the displayed card. */
export const zoneToDisplay = (rect: Rect, turn: Turn): Rect => toDisplay(rect, turn);

/** A zone of the displayed card, in percent, as the area on the work canvas, in percent. */
export const zoneToWork = (rect: Rect, turn: Turn): Rect => toWork(rect, turn);

/** Moves a text box of the recipe onto a zone of the displayed card. */
export function placeBox(recipe: Recipe, box: TextBox, zone: Rect, turn: Turn): TextBox {
  const k = aspect(recipe);
  const area = fromFootprint(toWork(zone, turn), box.rotation, k);
  return { ...box, x: area.x / 100, y: area.y / 100, w: area.w / 100, h: area.h / 100 };
}
