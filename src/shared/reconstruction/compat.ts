import type { PrintingMeta } from './types.ts';
import { fullArtBasicPacksBySet, unsupportedFullArtBasicSets } from './pack-table.ts';

export type CompatInput = PrintingMeta & {
  setType?: string; promoTypes?: string[]; typeLine: string;
  digital?: boolean; oversized?: boolean; textless?: boolean;
};

const LAYOUTS = new Set([
  'normal', 'token', 'double_faced_token', 'emblem', 'planar', 'battle', 'split', 'aftermath', 'flip',
  'adventure', 'modal_dfc', 'transform', 'meld', 'leveler', 'saga', 'class', 'case', 'prototype', 'mutate',
]);
const FRAMES = new Set(['1993', '1997', '2003', '2015', 'future']);
const BORDERS = new Set(['black', 'white', 'silver', 'gold', 'borderless']);
const REJECTED_SET_TYPES = new Set(['masterpiece', 'alchemy', 'minigame', 'vanguard']);
const FRAME_EFFECTS = new Set([
  'legendary', 'miracle', 'nyxtouched', 'enchantment', 'snow', 'devoid', 'extendedart', 'etched', 'draft',
  'tombstone', 'vehicle', 'fullart', 'lesson', 'spree', 'sunmoondfc', 'compasslanddfc', 'mooneldrazidfc', 'originpwdfc',
]);
const REJECTED_PROMO_TYPES = new Set(['poster', 'scroll', 'textless']);
const BORDERLESS_SET_TYPES = new Set(['box', 'memorabilia']);

/**
 * True when the renderer can rebuild this printing. It cannot rebuild custom one-off frames,
 * masterpiece and digital cards, art series, and other printings outside the supported frame set.
 * Supported: extended art, etched, borderless (2015 frame), full-art lands (2003 and 2015 frames) and Universes Beyond. Showcase, inverted and companion frames have no matching cardconjurer pack and stay rejected.
 */
export function isReconstructable(meta: CompatInput): boolean {
  const setType = meta.setType ?? '';
  if (meta.digital || meta.oversized || meta.textless) return false;
  if (!LAYOUTS.has(meta.layout)) return false;
  if (!FRAMES.has(meta.frame)) return false;
  if (!BORDERS.has(meta.borderColor)) return false;
  if (REJECTED_SET_TYPES.has(setType)) return false;
  // Full-art basics of mapped sets keep their frame effects and borderless border (UNF, EOE inverted/galaxy basics).
  const fullArtBasic = meta.fullArt && (meta.frame === '2015' || meta.frame === '2003')
    && /\bBasic\b/.test(meta.typeLine) && /\bLand\b/.test(meta.typeLine)
    && fullArtBasicPacksBySet[meta.setCode.toLowerCase()] !== undefined;
  if (meta.fullArt && /\bBasic\b/.test(meta.typeLine) && unsupportedFullArtBasicSets.includes(meta.setCode.toLowerCase())) return false;
  if (!fullArtBasic && meta.frameEffects.some((effect) => !FRAME_EFFECTS.has(effect))) return false;
  if ((meta.promoTypes ?? []).some((promo) => REJECTED_PROMO_TYPES.has(promo))) return false;
  if (meta.fullArt && !((meta.frame === '2015' || meta.frame === '2003') && meta.typeLine.includes('Land'))) return false;
  if (!fullArtBasic && meta.borderColor === 'borderless' && (meta.frame !== '2015' || BORDERLESS_SET_TYPES.has(setType))) return false;
  return true;
}
