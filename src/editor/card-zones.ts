import { defaultZones } from '../shared/model.js';
import type { Card, Zones } from '../shared/model.js';
import { frameAppearance } from '../shared/templates.js';
import { getCatalog } from './reconstruction/catalog.js';
import { cardRecipe, isReconstructed, recipeZones } from './reconstruction/recipe.js';

export function cardZones(card: Card): Zones {
  const base = frameAppearance(card.frame)?.zones ?? (isReconstructed(card) && getCatalog() ? recipeZones(cardRecipe(card), defaultZones) : defaultZones);
  const artZone = card.frame.kind === 'printing' ? card.frame.artZone : undefined;
  return { ...base, ...(artZone && { art: artZone }), ...card.zoneOverrides };
}
