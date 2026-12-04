import type { Project } from '../shared/model.js';
import type { ExportRequest } from '../shared/mcp-export.js';
import { translate } from '../shared/i18n.js';
import { cardArchiveLimit, pdfMaxBytes, printSheets } from '../shared/print.js';
import { projectCards } from '../shared/templates.js';
import { cardArchiveBatches } from './card-archive.js';
import { encodeCardImage, imageFaces, imageGeometry, renderCardImage } from './card-images.js';
import { createPdf } from './pdf.js';
import { loadCatalog } from './reconstruction/catalog.js';

let batches: ReturnType<typeof cardArchiveBatches> | undefined;

async function renderExport(project: Project, request: ExportRequest) {
  await loadCatalog();
  const all = projectCards(project);
  if (!all.length) throw new Error('Il progetto è vuoto.');
  const wanted = request.cardIds && new Set(request.cardIds);
  const cards = wanted && request.format !== 'preview' ? all.filter(card => wanted.has(card.id)) : all;
  if (!cards.length) throw new Error('Nessuna delle carte indicate è nel progetto.');
  if (request.format === 'preview') {
    const { cardId, back, dpi, bleed, customMm, fill, color } = request.options;
    const card = all.find(item => item.id === cardId);
    if (!card) throw new Error('Carta non trovata nel progetto.');
    if (back && !card.source.images.back) throw new Error('La carta non ha un retro.');
    const output = document.createElement('canvas');
    const warning = await renderCardImage(output, document.createElement('canvas'), card, back, imageGeometry(dpi, bleed, customMm), fill, color);
    if (warning) throw new Error(translate('en', warning));
    return { data: await encodeCardImage(output, 'png', dpi, 100) };
  }
  if (request.format === 'pdf') {
    if (cards.reduce((sum, card) => sum + card.count, 0) > 1500) {
      throw new Error('Il PDF può contenere al massimo 1500 copie per esportazione.');
    }
    const settings = request.options;
    const data = await createPdf(printSheets(cards, settings), settings, project.name, () => {});
    if (data.length > pdfMaxBytes) throw new Error('Il PDF supera 256 MB.');
    return { data };
  }

  const settings = request.options;
  const faces = imageFaces(cards, settings.backs);
  const total = faces.reduce((sum, { card }) => sum + (settings.copies ? card.count : 1), 0);
  if (total > cardArchiveLimit) throw new Error(`Lo ZIP può contenere al massimo ${cardArchiveLimit} immagini.`);
  const geometry = imageGeometry(settings.dpi, settings.bleed, settings.customMm);
  batches = cardArchiveBatches(faces, { ...settings, geometry });
  return { archive: true };
}

Object.assign(globalThis, {
  async renderExport(project: Project, request: ExportRequest) {
    try {
      return await renderExport(project, request);
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : String(cause) };
    }
  },
  async nextArchiveBatch() {
    try {
      const batch = await batches?.next();
      return batch && !batch.done ? batch.value : null;
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : String(cause) };
    }
  }
});
