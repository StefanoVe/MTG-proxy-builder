import type { CardData, Project } from '../shared/model.js';

export type PrintingFetch = (printingId: string) => Promise<Pick<CardData, 'printing' | 'flavor'> | null>;

/**
 * Fills `source.printing` (and an empty flavor) on cards saved before the original frame was rebuilt, or without promoTypes.
 * Returns the ids of patched cards mapped to their patch, or an empty map when nothing was missing.
 * Network errors for one printing are swallowed; the card is retried on the next open.
 */
export async function fetchPrintingPatches(project: Project, fetchById: PrintingFetch) {
  const ids = [...new Set(project.cards.filter(card => card.source.printingId && (!card.source.printing || card.source.printing.promoTypes === undefined)).map(card => card.source.printingId))];
  const found = new Map<string, Pick<CardData, 'printing' | 'flavor'>>();
  for (const id of ids) {
    try {
      const data = await fetchById(id);
      if (data?.printing) found.set(id, data);
    } catch { /* offline or rate limited: try again later */ }
  }
  return found;
}

/** Applies fetched patches to a project, touching only `source.printing`, `source.flavor` and an untouched empty `fields.flavor`. Printings saved without promoTypes are refreshed and keep their side. */
export function applyPrintingPatches(project: Project, found: Map<string, Pick<CardData, 'printing' | 'flavor'>>): Project | null {
  let changed = false;
  const cards = project.cards.map(card => {
    const data = found.get(card.source.printingId);
    if (!data?.printing || (card.source.printing && card.source.printing.promoTypes !== undefined)) return card;
    changed = true;
    const printing = { ...data.printing, ...(card.source.printing?.side !== undefined && { side: card.source.printing.side }) };
    const flavor = !card.source.flavor && data.flavor ? data.flavor : card.source.flavor;
    const fields = flavor !== card.source.flavor && !card.fields.flavor ? { ...card.fields, flavor } : card.fields;
    return { ...card, fields, source: { ...card.source, printing, flavor } };
  });
  return changed ? { ...project, cards } : null;
}

export async function backfillPrinting(project: Project, fetchById: PrintingFetch): Promise<Project | null> {
  return applyPrintingPatches(project, await fetchPrintingPatches(project, fetchById));
}
