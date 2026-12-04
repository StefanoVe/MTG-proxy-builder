import type { PackCatalog } from '../../shared/reconstruction/types.js';

let catalog: PackCatalog | undefined;
let pending: Promise<PackCatalog> | undefined;

/** Loads the cardconjurer pack catalog once, in its own chunk. */
export function loadCatalog(): Promise<PackCatalog> {
  pending ??= import('../../shared/reconstruction/packs.json').then(module => (catalog = module.default as unknown as PackCatalog));
  return pending;
}

/** The catalog once loaded, otherwise undefined. */
export const getCatalog = () => catalog;
