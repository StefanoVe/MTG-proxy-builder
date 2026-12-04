import { defaultZones, sideOrientation } from '../shared/model.js';
import type { Card, Zones } from '../shared/model.js';
import { frameAppearance } from '../shared/templates.js';
import { getCatalog } from './reconstruction/catalog.js';
import { turnOf } from '../shared/reconstruction/orientation.js';
import { cardRecipe, isReconstructed, recipeZones } from './reconstruction/recipe.js';

export function cardZones(card: Card): Zones {
  const reconstructed = isReconstructed(card) && getCatalog() ? cardRecipe(card) : undefined;
  const base = frameAppearance(card.frame)?.zones ?? (reconstructed ? recipeZones(reconstructed, defaultZones, turnOf(reconstructed, sideOrientation(card) === 'landscape')) : defaultZones);
  const artZone = card.frame.kind === 'printing' ? card.frame.artZone : undefined;
  return { ...base, ...(artZone && { art: artZone }), ...card.zoneOverrides };
}
