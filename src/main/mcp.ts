import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { app, BrowserWindow, nativeImage } from 'electron';
import { constants } from 'node:fs';
import { Socket } from 'node:net';
import { copyFile, link, readdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { parseDeck } from '../shared/deck.js';
import { loadDeckCards } from '../shared/deck-import.js';
import { matchBatch, matchesCardSearch } from '../shared/deck.js';
import { archiveOptions, pdfOptions, previewOptions } from '../shared/mcp-export.js';
import type { ExportRequest } from '../shared/mcp-export.js';
import { manaFiles } from '../shared/mana-catalog.js';
import {
  cardSchema, createCard, createProject, defaultCrop, defaultZones, frameColors, frameSetSchema, frameTextAreas, isCardModified, presetSchema, projectSchema, statsKinds, statsStyles, templateNames, tones
} from '../shared/model.js';
import type { Card, Project } from '../shared/model.js';
import { enginePresets } from '../shared/reconstruction/types.js';
import {
  backKeys, changePrinting, copyCardStyle, customCard, deleteFrameSet, deletePreset, fail, frontKeys, hasBackFace, newAssetRefs, patchCardSide, patchProject,
  projectKeys, resetCardSide, sourceKeys, summarizeCard, upsertFrameSet, upsertPreset
} from '../shared/project-edit.js';
import { projectCards, templateAppearance } from '../shared/templates.js';
import { openCardArchive } from './card-archive.js';
import { getCard, printings, resolveDeck, search } from './catalog.js';
import { backfillPrinting } from './printing-backfill.js';
import { listSystemFonts } from './fonts.js';
import {
  assetInfo, deleteProject, getProject, imageLimit, listProjects, missingAssets, readAsset, readLimitedFile, saveProject, storeImage
} from './storage.js';

const id = z.uuid();
const projectId = id.describe('UUID of a saved project.');
const printingId = id.describe('Scryfall printing UUID.');
const decklist = z.string().min(1).max(512_000).refine(value => value.trim().length > 0, 'Enter a decklist.')
  .describe('Decklist text, one card per line. Example: 2 Lightning Bolt (2X2) 117.');
const name = projectSchema.shape.name.trim().min(1);
const cardId = id.describe('UUID of a card in the project (see list_cards).');
const cardIds = z.array(id).min(1).max(1500).describe('UUIDs of cards in the project.');
const side = z.enum(['front', 'back']).default('front').describe('Which physical face to act on.');
const patch = z.record(z.string(), z.unknown());
const absolutePath = z.string().min(1).max(4096).refine(isAbsolute, 'Use an absolute path.');
const readOnly = { readOnlyHint: true, openWorldHint: false };
const catalogRead = { readOnlyHint: true, openWorldHint: true };
const write = { destructiveHint: false, openWorldHint: false };
const destructive = { destructiveHint: true, openWorldHint: false };
const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp'];
const exportPage = fileURLToPath(new URL('../../dist/mcp-export.html', import.meta.url));
let pendingExport = Promise.resolve();
let pendingEdit = Promise.resolve();

function result(data: Record<string, unknown>) {
  return { structuredContent: data, content: [{ type: 'text' as const, text: JSON.stringify(data) }] };
}

function parseList(text: string) {
  const parsed = parseDeck(text);
  if (parsed.entries.length > 1500) throw new Error('Il progetto può contenere al massimo 1500 righe.');
  return parsed;
}

async function publishExport(temp: string, path: string) {
  // A hard link publishes the complete file atomically and fails if the destination exists.
  await link(temp, path).catch(async (cause: NodeJS.ErrnoException) => {
    if (!['ENOSYS', 'ENOTSUP', 'EOPNOTSUPP', 'EPERM', 'EXDEV'].includes(cause.code ?? '')) throw cause;
    await copyFile(temp, path, constants.COPYFILE_EXCL);
  });
}

async function saveArchive(renderer: BrowserWindow, temp: string, path: string) {
  const archive = await openCardArchive(temp);
  try {
    for (;;) {
      const batch: { paths: string[]; data: Uint8Array } | { error: string } | null =
        await renderer.webContents.executeJavaScript('globalThis.nextArchiveBatch()');
      if (!batch) break;
      if ('error' in batch) throw new Error(batch.error);
      await archive.append(batch.paths, batch.data);
    }
    const bytes = await archive.finish();
    await publishExport(temp, path);
    return { path, bytes };
  } finally {
    await archive.discard();
  }
}

async function withRenderer<T>(
  project: Project, request: ExportRequest,
  use: (renderer: BrowserWindow, response: { data: Uint8Array } | { archive: true }) => Promise<T>
) {
  const renderer = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  try {
    renderer.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    renderer.webContents.on('will-navigate', event => event.preventDefault());
    await renderer.loadFile(exportPage);
    const response: { data: Uint8Array } | { archive: true } | { error: string } = await renderer.webContents.executeJavaScript(
      `globalThis.renderExport(${JSON.stringify(project)}, ${JSON.stringify(request)})`
    );
    if ('error' in response) throw new Error(response.error);
    return await use(renderer, response);
  } finally {
    if (!renderer.isDestroyed()) renderer.destroy();
  }
}

async function renderFile(project: Project, path: string, request: ExportRequest) {
  if (request.format === 'preview' || extname(path).toLowerCase() !== `.${request.format}`) throw new Error(`Usa un percorso .${request.format}.`);
  return withRenderer(project, request, async (renderer, response) => {
    const temp = join(dirname(path), `.mtg-export-${crypto.randomUUID()}.tmp`);
    if ('archive' in response) return saveArchive(renderer, temp, path);
    try {
      await writeFile(temp, response.data, { flag: 'wx', mode: 0o600 });
      await publishExport(temp, path);
      return { path, bytes: response.data.byteLength };
    } finally {
      await rm(temp, { force: true });
    }
  });
}

function queueRender<T>(run: () => Promise<T>) {
  const job = pendingExport.then(run);
  pendingExport = job.then(() => {}, () => {});
  return job;
}

/** Cards saved before the original frame was rebuilt get their printing data here, since this process owns the project. */
async function getRenderable(id: string) {
  const project = await getProject(id);
  const patched = await backfillPrinting(project, printingId => getCard(printingId, false));
  if (!patched) return project;
  await saveProject(patched);
  return patched;
}

async function exportProject(id: string, path: string, request: ExportRequest) {
  return result(await queueRender(async () => renderFile(await getRenderable(id), path, request)));
}

async function previewCard(projectId: string, options: z.infer<typeof previewOptions>) {
  const bytes = await queueRender(async () => withRenderer(await getRenderable(projectId), { format: 'preview', options }, async (_renderer, response) => {
    if (!('data' in response)) throw new Error('Preview failed.');
    return response.data;
  }));
  return {
    structuredContent: { projectId, cardId: options.cardId, back: options.back, dpi: options.dpi, bytes: bytes.byteLength },
    content: [{ type: 'image' as const, data: Buffer.from(bytes).toString('base64'), mimeType: 'image/png' }]
  };
}

/** Serialised read-modify-write of one project. Every new asset reference must already be in the image library. */
function edit<T extends Record<string, unknown>>(projectId: string, change: (project: Project) => Promise<{ project: Project; data: T }> | { project: Project; data: T }) {
  const job = pendingEdit.then(async () => {
    const before = await getProject(projectId);
    const { project, data } = await change(before);
    const next = fail(projectSchema, project);
    if (new Set(next.cards.map(card => card.id)).size !== next.cards.length) throw new Error('Gli ID delle carte devono essere univoci nel progetto.');
    const missing = await missingAssets(newAssetRefs(before, next));
    if (missing.length) throw new Error(`Unknown asset IDs: ${missing.join(', ')}. Import the image first (import_image, import_image_data).`);
    await saveProject(next);
    return result({ projectId, cardRows: next.cards.length, ...data });
  });
  pendingEdit = job.then(() => {}, () => {});
  return job;
}

function findCards(project: Project, ids: string[]) {
  const missing = ids.filter(wanted => !project.cards.some(card => card.id === wanted));
  if (missing.length) throw new Error(`Cards not found in the project: ${missing.join(', ')}.`);
  return new Set(ids);
}

async function resolveCards(decklist: string, allowPartial: boolean) {
  const { entries, errors } = parseList(decklist);
  if (!entries.length) return { errors: [...errors, 'La lista non contiene carte.'] };
  if (errors.length && !allowPartial) return { errors };
  const loaded = await loadDeckCards(entries, await resolveDeck(entries), getCard);
  const cards = loaded.flatMap(({ card, error }) => {
    if (error) errors.push(error);
    if (!card) return [];
    if (card.source.images.front) return [card];
    errors.push(`${card.source.name} · ${card.source.images.error ?? 'Scansione dell’edizione non disponibile.'}`);
    return [];
  });
  if (!cards.length || (errors.length && !allowPartial)) return { errors };
  return { cards, errors };
}

function insertCards(project: Project, additions: Card[], index?: number): Project {
  const at = index === undefined ? project.cards.length : Math.min(index, project.cards.length);
  return { ...project, cards: [...project.cards.slice(0, at), ...additions, ...project.cards.slice(at)] };
}

const imageMime = (type: string) => type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpeg';

function modelReference() {
  const appearance = (template: keyof typeof templateNames) => templateAppearance({ kind: 'template', template });
  return {
    editing: {
      patches: 'update_cards, update_project and update_assets use JSON merge patch (RFC 7396): objects merge recursively, null deletes a key, arrays and scalars replace. A frame with a different kind than the current one replaces it.',
      cardKeys: { front: frontKeys, back: backKeys, source: sourceKeys }, projectKeys,
      cardFields: ['name', 'mana', 'type', 'rules', 'flavor', 'artist', 'power', 'toughness', 'loyalty', 'defense'],
      assets: 'Images are referenced by 64-hex asset IDs from import_image, import_image_data or apply_artwork_folder. Card art goes in card.art; frame PNGs (transparent) in frame.asset.',
      frames: {
        printing: { kind: 'printing', artZone: '{x,y,w,h} in percent, optional', note: 'Original frame rebuilt from the printing; text edits are drawn on it and never change the frame. artZone overrides the art window.' },
        builtIn: { kind: 'modern | classic', tone: tones },
        enginePreset: { kind: 'engine-preset', preset: enginePresets.join(' | '), note: 'Forces an engine frame family whatever the card printings are; layout-driven frames (planeswalker, split, saga...) keep their own frame. Valid per card face and as project frame.' },
        template: { kind: 'template', template: Object.keys(templateNames), appearance: 'optional TemplateAppearance, see get_schema' },
        custom: { kind: 'custom', asset: '<asset id>', zones: 'all of art, title, type, rules, stats, artist as percent rects', textColor: '#rrggbb', fontFamily: 'string', appearance: 'optional' },
        colorSet: { kind: 'color-set', set: 'a frame set object (card) or id of project.frameSets (project.frame)' },
        projectOnly: { kind: 'preset', id: '<preset id>' }
      },
      projectFrame: 'project.frame, when set, replaces the frame of every editable card that has no frameOverride. A card side keeps its own frame with frameOverride: true.',
      zones: { default: defaultZones, units: 'percent of the card width and height' },
      cardZoneAreas: ['art', 'title', 'type', 'rules', 'stats', 'artist']
    },
    enums: {
      tones, frameColors, frameTextAreas, statsStyles, statsKinds, templates: Object.keys(templateNames),
      motifs: ['frame', 'corners', 'flourish', 'seal'], crop: defaultCrop,
      symbols: 'list_symbols', fonts: 'list_fonts'
    },
    defaults: { 'full-art': appearance('full-art'), 'extended-art': appearance('extended-art') },
    export: {
      pdf: Object.keys(pdfOptions.shape), cards: Object.keys(archiveOptions.shape), preview: Object.keys(previewOptions.shape),
      limits: { cardRows: 1500, copiesPerPdf: 1500, archiveImages: 3000 }
    },
    notes: [
      'The open editor reloads a project automatically when MCP changes it. Avoid editing the same project in both places at once.',
      'Text fields use symbols like {T}, {W/U}, {U/P}. Use list_symbols for the valid tokens.'
    ]
  };
}

function schemaOf(target: 'project' | 'card' | 'preset' | 'frameSet') {
  const schema = { project: projectSchema, card: cardSchema, preset: presetSchema, frameSet: frameSetSchema }[target];
  return z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any', reused: 'inline' });
}

function createServer() {
  const server = new McpServer({ name: 'mtg-proxy-builder', version: app.getVersion() });

  server.registerTool('list_projects', {
    description: 'List projects saved in the local MTG Proxy Builder library.',
    inputSchema: z.object({}), annotations: readOnly
  }, async () => result({ projects: await listProjects() }));

  server.registerTool('get_project', {
    description: 'Read the saved project and its card IDs, fields, artwork, and frame settings.',
    inputSchema: z.object({ projectId }), annotations: readOnly
  }, async ({ projectId }) => result({ project: await getProject(projectId) }));

  server.registerTool('describe_model', {
    description: 'Explain how to edit projects: patch semantics, allowed card keys, frame kinds, zones, enums, template defaults and export options. Read this first.',
    inputSchema: z.object({}), annotations: readOnly
  }, () => result(modelReference()));

  server.registerTool('get_schema', {
    description: 'JSON Schema (input side) for a full project, card, preset or frame set, for building patches and documents.',
    inputSchema: z.object({ target: z.enum(['project', 'card', 'preset', 'frameSet']) }), annotations: readOnly
  }, ({ target }) => result({ target, schema: schemaOf(target) }));

  server.registerTool('list_fonts', {
    description: 'System font families usable as fontFamily in frames and templates.',
    inputSchema: z.object({}), annotations: readOnly
  }, async () => result({ fonts: await listSystemFonts() }));

  server.registerTool('list_symbols', {
    description: 'Valid mana and rules symbol tokens (without braces) for text fields and symbolOverrides.',
    inputSchema: z.object({}), annotations: readOnly
  }, () => result({ symbols: Object.keys(manaFiles) }));

  server.registerTool('search_cards', {
    description: 'Look up a Magic card by name in Scryfall. Returns an exact printing or suggestions.',
    inputSchema: z.object({ name: z.string().trim().min(1).max(300) }), annotations: catalogRead
  }, async ({ name }) => result(await search(name)));

  server.registerTool('list_printings', {
    description: 'List editions of a card given any Scryfall printing ID of that card.',
    inputSchema: z.object({ printingId }), annotations: catalogRead
  }, async ({ printingId }) => result({ printings: await printings(printingId) }));

  server.registerTool('get_printing', {
    description: 'Read card details for one Scryfall printing. Optionally cache the scans and artwork locally.',
    inputSchema: z.object({ printingId, cacheImages: z.boolean().default(false) }),
    annotations: { destructiveHint: false, openWorldHint: true }
  }, async ({ printingId, cacheImages }) => result({ card: await getCard(printingId, cacheImages) }));

  server.registerTool('parse_decklist', {
    description: 'Parse decklist text and report invalid lines. Works offline.',
    inputSchema: z.object({ decklist }), annotations: readOnly
  }, ({ decklist }) => result(parseList(decklist)));

  server.registerTool('import_decklist', {
    description: 'Resolve a decklist through Scryfall, cache its images, and save it as a new project. Set allowPartial to save valid rows even when some rows fail.',
    inputSchema: z.object({ name, decklist, allowPartial: z.boolean().default(false) }),
    annotations: { destructiveHint: false, openWorldHint: true }
  }, async ({ name, decklist, allowPartial }) => {
    const { cards, errors } = await resolveCards(decklist, allowPartial);
    if (!cards) return result({ errors });
    const project = projectSchema.parse({ ...createProject(), name, cards });
    await saveProject(project);
    return result({ projectId: project.id, cardRows: cards.length, errors });
  });

  server.registerTool('save_project_copy', {
    description: 'Save a complete project document as a new project with a fresh ID. Use get_project as a starting point to edit cards or settings.',
    inputSchema: z.object({ project: projectSchema }), annotations: write
  }, async ({ project }) => {
    if (new Set(project.cards.map(card => card.id)).size !== project.cards.length) {
      throw new Error('Gli ID delle carte devono essere univoci nel progetto.');
    }
    const copy = { ...project, id: crypto.randomUUID() };
    await saveProject(copy);
    return result({ projectId: copy.id, name: copy.name });
  });

  server.registerTool('create_project', {
    description: 'Create an empty project.',
    inputSchema: z.object({ name }), annotations: write
  }, async ({ name }) => {
    const project = { ...createProject(), name };
    await saveProject(project);
    return result({ projectId: project.id, name });
  });

  server.registerTool('duplicate_project', {
    description: 'Copy a project, with all its cards, presets and frame sets, under a new ID.',
    inputSchema: z.object({ projectId, name: name.optional() }), annotations: write
  }, async ({ projectId, name }) => {
    const source = await getProject(projectId);
    const copy = { ...source, id: crypto.randomUUID(), name: name ?? `${source.name} (copy)`.slice(0, 100) };
    await saveProject(copy);
    return result({ projectId: copy.id, name: copy.name });
  });

  server.registerTool('replace_project', {
    description: 'Overwrite an existing project with a complete document. The document id selects the project and must exist. Prefer the targeted editing tools.',
    inputSchema: z.object({ project: projectSchema }), annotations: destructive
  }, ({ project }) => edit(project.id, () => ({ project, data: { name: project.name } })));

  server.registerTool('delete_project', {
    description: 'Permanently delete a saved project. Images stay in the library.',
    inputSchema: z.object({ projectId }), annotations: destructive
  }, async ({ projectId }) => {
    const job = pendingEdit.then(async () => { await getProject(projectId); await deleteProject(projectId); });
    pendingEdit = job.then(() => {}, () => {});
    await job;
    return result({ deleted: projectId });
  });

  server.registerTool('update_project', {
    description: 'Merge-patch project settings: name, frame (shared frame for all cards), fullArtBase, templateAppearances. Set a key to null to remove it. See describe_model.',
    inputSchema: z.object({ projectId, patch }), annotations: write
  }, ({ projectId, patch }) => edit(projectId, project => ({ project: patchProject(project, patch), data: {} })));

  server.registerTool('list_cards', {
    description: 'List the cards of a project with their IDs, optionally filtered by text (name, type, rules) or modified state.',
    inputSchema: z.object({ projectId, query: z.string().max(300).optional(), modified: z.boolean().optional() }), annotations: readOnly
  }, async ({ projectId, query, modified }) => {
    const project = await getProject(projectId);
    const cards = project.cards.map((card, index) => ({ card, index }))
      .filter(({ card }) => (modified === undefined || isCardModified(card) === modified) && (!query || matchesCardSearch(card, query, 'en', 'Untitled')))
      .map(({ card, index }) => summarizeCard(card, index));
    return result({ name: project.name, total: project.cards.length, cards });
  });

  server.registerTool('get_card', {
    description: 'Read one card. With resolved=true the shared project frame and mirrored frames are applied, as the renderer sees it.',
    inputSchema: z.object({ projectId, cardId, side: side.optional(), resolved: z.boolean().default(false) }), annotations: readOnly
  }, async ({ projectId, cardId, side, resolved }) => {
    const project = await getProject(projectId);
    findCards(project, [cardId]);
    const card = project.cards.find(item => item.id === cardId)!;
    const view = resolved ? projectCards(project, [card])[0] : card;
    return result({ card: side === 'back' ? { ...view, ...(view.backSide ?? {}), backSide: undefined } : view });
  });

  server.registerTool('add_cards', {
    description: 'Resolve a decklist through Scryfall and append (or insert at index) the cards in an existing project.',
    inputSchema: z.object({ projectId, decklist, allowPartial: z.boolean().default(false), index: z.number().int().min(0).optional() }),
    annotations: { destructiveHint: false, openWorldHint: true }
  }, async ({ projectId, decklist, allowPartial, index }) => {
    const { cards, errors } = await resolveCards(decklist, allowPartial);
    if (!cards) return result({ errors });
    const saved = await edit(projectId, project => ({ project: insertCards(project, cards, index), data: { added: cards.map(card => summarizeCard(card)), errors } }));
    return saved;
  });

  server.registerTool('add_card', {
    description: 'Add one catalog card by Scryfall printing ID, with its scans cached locally.',
    inputSchema: z.object({ projectId, printingId, count: z.number().int().min(1).max(999).default(1), index: z.number().int().min(0).optional() }),
    annotations: { destructiveHint: false, openWorldHint: true }
  }, async ({ projectId, printingId, count, index }) => {
    const source = await getCard(printingId, true);
    if (!source.images.front) throw new Error(source.images.error ?? 'Scansione dell’edizione non disponibile.');
    const card = createCard(source, count);
    return edit(projectId, project => ({ project: insertCards(project, [card], index), data: { added: [summarizeCard(card)] } }));
  });

  server.registerTool('add_custom_card', {
    description: 'Add a blank custom card. Fields use the card side text fields; art is an asset ID from import_image.',
    inputSchema: z.object({
      projectId, count: z.number().int().min(1).max(999).default(1),
      fields: cardSchema.shape.fields.partial().optional(), art: z.string().regex(/^[a-f0-9]{64}$/).optional(),
      orientation: z.enum(['portrait', 'landscape']).optional(), index: z.number().int().min(0).optional()
    }), annotations: write
  }, ({ projectId, index, ...input }) => edit(projectId, project => {
    const card = customCard(input);
    return { project: insertCards(project, [card], index), data: { added: [summarizeCard(card)] } };
  }));

  server.registerTool('update_cards', {
    description: 'Merge-patch one or more cards (fields, count, art, crop, frame, zoneOverrides, hiddenZones, text styles, stats and divider overrides, frameMirror, frameOverride). Use side=back for the second face. null removes a key. Applies to all listed cards. See describe_model.',
    inputSchema: z.object({ projectId, cardIds, side, patch }), annotations: write
  }, ({ projectId, cardIds, side, patch }) => edit(projectId, project => {
    const wanted = findCards(project, cardIds);
    return {
      project: { ...project, cards: project.cards.map(card => wanted.has(card.id) ? patchCardSide(card, side === 'back', patch) : card) },
      data: { updated: [...wanted] }
    };
  }));

  server.registerTool('reset_card', {
    description: 'Restore a card side to its printing: text, artwork, frame and adjustments. Custom cards return to blank.',
    inputSchema: z.object({ projectId, cardIds, side }), annotations: destructive
  }, ({ projectId, cardIds, side }) => edit(projectId, project => {
    const wanted = findCards(project, cardIds);
    return {
      project: { ...project, cards: project.cards.map(card => wanted.has(card.id) ? resetCardSide(card, side === 'back') : card) },
      data: { reset: [...wanted] }
    };
  }));

  server.registerTool('change_printing', {
    description: 'Switch a card to another Scryfall printing. Edited text stays; untouched text follows the new printing. Art is dropped unless keepArt is set.',
    inputSchema: z.object({ projectId, cardId, printingId, keepArt: z.boolean().default(false) }),
    annotations: { destructiveHint: false, openWorldHint: true }
  }, async ({ projectId, cardId, printingId, keepArt }) => {
    const source = await getCard(printingId, true);
    if (!source.images.front) throw new Error(source.images.error ?? 'Scansione dell’edizione non disponibile.');
    return edit(projectId, project => {
      findCards(project, [cardId]);
      return { project: { ...project, cards: project.cards.map(card => card.id === cardId ? changePrinting(card, source, keepArt) : card) }, data: { card: cardId } };
    });
  });

  server.registerTool('copy_card_style', {
    description: 'Copy frame and style settings (frame, zones, hidden zones, text and stats overrides) from one card side to other cards.',
    inputSchema: z.object({ projectId, fromCardId: cardId, fromSide: side.optional(), toCardIds: cardIds, toSide: side.optional() }), annotations: write
  }, ({ projectId, fromCardId, fromSide, toCardIds, toSide }) => edit(projectId, project => {
    const source = project.cards.find(card => card.id === fromCardId);
    if (!source) throw new Error('Source card not found in the project.');
    if (fromSide === 'back' && !hasBackFace(source)) throw new Error('The source card has no back face.');
    const wanted = findCards(project, toCardIds);
    return {
      project: { ...project, cards: project.cards.map(card => wanted.has(card.id) && card.id !== fromCardId
        ? copyCardStyle(source, fromSide === 'back', card, toSide === 'back') : card) },
      data: { updated: [...wanted].filter(id => id !== fromCardId) }
    };
  }));

  server.registerTool('remove_cards', {
    description: 'Remove cards from a project. Frame mirrors that pointed at them are cleared.',
    inputSchema: z.object({ projectId, cardIds }), annotations: destructive
  }, ({ projectId, cardIds }) => edit(projectId, project => {
    const wanted = findCards(project, cardIds);
    return { project: { ...project, cards: project.cards.filter(card => !wanted.has(card.id)) }, data: { removed: [...wanted] } };
  }));

  server.registerTool('move_card', {
    description: 'Move a card to a new position (0 is the first row).',
    inputSchema: z.object({ projectId, cardId, toIndex: z.number().int().min(0) }), annotations: write
  }, ({ projectId, cardId, toIndex }) => edit(projectId, project => {
    findCards(project, [cardId]);
    const cards = project.cards.filter(card => card.id !== cardId);
    cards.splice(Math.min(toIndex, cards.length), 0, project.cards.find(card => card.id === cardId)!);
    return { project: { ...project, cards }, data: { index: cards.findIndex(card => card.id === cardId) } };
  }));

  server.registerTool('save_preset', {
    description: 'Create or update a custom frame preset (asset, zones, textColor, fontFamily, appearance). Pass id to update. Use it as project frame with update_project {frame:{kind:"preset",id}}.',
    inputSchema: z.object({ projectId, preset: z.record(z.string(), z.unknown()) }), annotations: write
  }, ({ projectId, preset }) => edit(projectId, project => {
    const saved = upsertPreset(project, preset);
    return { project: saved.project, data: { presetId: saved.preset.id } };
  }));

  server.registerTool('delete_preset', {
    description: 'Delete a frame preset. A project frame that used it is cleared.',
    inputSchema: z.object({ projectId, presetId: id }), annotations: destructive
  }, ({ projectId, presetId }) => edit(projectId, project => ({ project: deletePreset(project, presetId), data: { deleted: presetId } })));

  server.registerTool('save_frame_set', {
    description: 'Create or update a frame set: up to six transparent PNG assets (W, U, B, R, G, C), mix flag, zones. Pass id to update; cards that embed the set are refreshed.',
    inputSchema: z.object({ projectId, frameSet: z.record(z.string(), z.unknown()) }), annotations: write
  }, ({ projectId, frameSet }) => edit(projectId, project => {
    const saved = upsertFrameSet(project, frameSet);
    return { project: saved.project, data: { frameSetId: saved.frameSet.id } };
  }));

  server.registerTool('delete_frame_set', {
    description: 'Delete a frame set. A project frame that used it is cleared; cards keep their embedded copy.',
    inputSchema: z.object({ projectId, frameSetId: id }), annotations: destructive
  }, ({ projectId, frameSetId }) => edit(projectId, project => ({ project: deleteFrameSet(project, frameSetId), data: { deleted: frameSetId } })));

  server.registerTool('import_image', {
    description: 'Import a local PNG, JPEG, or WebP. Use the returned asset ID for project artwork. With frame=true, requires a transparent PNG.',
    inputSchema: z.object({ path: absolutePath, frame: z.boolean().default(false) }),
    annotations: { ...write, idempotentHint: true }
  }, async ({ path, frame }) => result({ asset: await storeImage(await readLimitedFile(path, imageLimit), basename(path), frame) }));

  server.registerTool('import_image_data', {
    description: 'Import a PNG, JPEG, or WebP sent as base64 (up to 24 MB of data). With frame=true, requires a transparent PNG.',
    inputSchema: z.object({ name: z.string().min(1).max(255), dataBase64: z.string().min(1).max(33_554_432), frame: z.boolean().default(false) }),
    annotations: { ...write, idempotentHint: true }
  }, async ({ name, dataBase64, frame }) => result({ asset: await storeImage(Buffer.from(dataBase64, 'base64'), name, frame) }));

  server.registerTool('apply_artwork_folder', {
    description: 'Import every image in a local folder and assign it to the card named like the file (Lightning Bolt.jpg). kind=art sets the artwork, kind=frame sets a custom frame (transparent PNGs). Cards that already have an override are skipped unless overwrite is true.',
    inputSchema: z.object({ projectId, folder: absolutePath, kind: z.enum(['art', 'frame']).default('art'), overwrite: z.boolean().default(false) }),
    annotations: write
  }, ({ projectId, folder, kind, overwrite }) => edit(projectId, async project => {
    const files = (await readdir(folder, { withFileTypes: true })).filter(entry => entry.isFile() && imageExtensions.includes(extname(entry.name).toLowerCase()))
      .map(entry => join(folder, entry.name)).sort();
    if (files.length > 1500) throw new Error('Too many images in the folder (limit 1500).');
    const assets = [];
    const errors: string[] = [];
    for (const path of files) {
      try {
        assets.push(await storeImage(await readLimitedFile(path, imageLimit), basename(path), kind === 'frame'));
      } catch (cause) {
        errors.push(`${basename(path)} · ${cause instanceof Error ? cause.message : 'unreadable'}`);
      }
    }
    const rows = matchBatch(assets, project.cards, kind);
    const chosen = new Map(rows.filter(row => row.cardId && (row.accept || overwrite)).map(row => [row.cardId, row.asset.id]));
    const cards = project.cards.map(card => {
      const asset = chosen.get(card.id);
      if (!asset) return card;
      return kind === 'art' ? { ...card, art: asset, crop: defaultCrop } : { ...card, frame: { kind: 'custom' as const, asset, zones: defaultZones } };
    });
    return {
      project: { ...project, cards },
      data: {
        applied: rows.filter(row => chosen.get(row.cardId) === row.asset.id).map(row => ({ file: row.asset.name, cardId: row.cardId, asset: row.asset.id })),
        skippedExisting: rows.filter(row => row.cardId && !chosen.has(row.cardId)).map(row => row.asset.name),
        unmatched: rows.filter(row => !row.cardId).map(row => row.asset.name), errors
      }
    };
  }));

  server.registerTool('list_assets', {
    description: 'List the images a project references (artwork, frames, symbols, decorations), with size and dimensions.',
    inputSchema: z.object({ projectId }), annotations: readOnly
  }, async ({ projectId }) => {
    const ids = [...newAssetRefs({}, await getProject(projectId))].slice(0, 500);
    const infos = await Promise.all(ids.map(id => assetInfo(id).catch(() => ({ id, missing: true }))));
    return result({ assets: infos });
  });

  server.registerTool('get_asset', {
    description: 'View an image from the library, scaled down to maxSize pixels on the longest side.',
    inputSchema: z.object({ assetId: z.string().regex(/^[a-f0-9]{64}$/), maxSize: z.number().int().min(64).max(2048).default(1024) }), annotations: readOnly
  }, async ({ assetId, maxSize }) => {
    const { bytes, type } = await readAsset(assetId);
    let data: Buffer = bytes;
    let mimeType = type;
    if (type !== 'image/webp') {
      const image = nativeImage.createFromBuffer(bytes);
      const { width, height } = image.getSize();
      if (Math.max(width, height) > maxSize) {
        const scale = maxSize / Math.max(width, height);
        const small = image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'good' });
        data = type === 'image/png' ? small.toPNG() : small.toJPEG(88);
      }
    } else if (bytes.length > 4_000_000) {
      throw new Error('WebP image is too large to return; use render_card instead.');
    }
    return { structuredContent: { assetId, mimeType, format: imageMime(mimeType), bytes: data.length },
      content: [{ type: 'image' as const, data: data.toString('base64'), mimeType }] };
  });

  server.registerTool('render_card', {
    description: 'Render one card face to a PNG exactly as it will print, and return the image. Use it to check edits.',
    inputSchema: previewOptions.extend({ projectId }), annotations: readOnly
  }, ({ projectId, ...options }) => previewCard(projectId, options));

  server.registerTool('export_pdf', {
    description: 'Export a saved project to an A4 or Letter PDF at a new absolute file path. The parent directory must exist. Pass cardIds to export only some cards.',
    inputSchema: pdfOptions.extend({ projectId, path: absolutePath, cardIds: cardIds.optional() }), annotations: write
  }, ({ projectId, path, cardIds, ...options }) => exportProject(projectId, path, { format: 'pdf', options, cardIds }));

  server.registerTool('export_cards', {
    description: 'Export individual cards as a PNG or JPG ZIP at a new absolute file path. The parent directory must exist. Pass cardIds to export only some cards.',
    inputSchema: archiveOptions.extend({ projectId, path: absolutePath, cardIds: cardIds.optional() }), annotations: write
  }, ({ projectId, path, cardIds, ...options }) => exportProject(projectId, path, { format: 'zip', options, cardIds }));

  return server;
}

export function startMcp() {
  // The packaged Windows app is a GUI process: process.stdin reaches EOF immediately, so read the inherited pipe directly.
  const stdin = process.platform === 'win32' ? new Socket({ fd: 0, readable: true, writable: false }) : process.stdin;
  const wire = new StdioServerTransport(stdin);
  const server = serveStdio(createServer, { transport: wire, onerror: error => console.error(error.message) });
  const stop = (event: string) => () => {
    console.error(`MCP stdin ${event}; shutting down.`);
    void server.close().finally(() => app.quit());
  };
  stdin.once('end', stop('end'));
  stdin.once('close', stop('close'));
}
