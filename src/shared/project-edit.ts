import { z } from 'zod';
import type { Card, FrameSet, Preset, Project } from './model.js';
import {
  assetId, blankCard, cardSchema, cardSide, createCard, frameSetSchema, isCardModified, presetSchema, projectSchema, rebaseBackSide, sideFrameSettings, sideState
} from './model.ts';

type Patch = Record<string, unknown>;
const isObject = (value: unknown): value is Patch => typeof value === 'object' && value !== null && !Array.isArray(value);

/** RFC 7396 merge patch: objects merge recursively, `null` deletes a key, everything else (arrays included) replaces. */
export function mergePatch(target: unknown, patch: unknown): unknown {
  if (!isObject(patch)) return patch;
  const result: Patch = isObject(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (key === '__proto__') continue;
    if (value === null) delete result[key];
    else result[key] = mergePatch(result[key], value);
  }
  return result;
}

export function fail<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return parsed.data;
}

const sideKeys = ['fields', 'art', 'zoneOverrides', 'hiddenZones', 'frameOverride', 'textStyleOverrides', 'dividerOverrides',
  'statsOverrides', 'textAlignOverrides', 'frameMirror', 'crop', 'frame'];
export const frontKeys = ['count', 'source', ...sideKeys];
export const backKeys = sideKeys;
export const sourceKeys = ['orientation', 'backOrientation', 'colors'];
export const projectKeys = ['name', 'frame', 'printingEditTemplate', 'fullArtBase', 'templateAppearances'];

function checkKeys(patch: Patch, allowed: string[], what: string) {
  const unknown = Object.keys(patch).filter(key => !allowed.includes(key));
  if (unknown.length) throw new Error(`Unknown ${what} keys: ${unknown.join(', ')}. Allowed: ${allowed.join(', ')}.`);
}

/** A frame of a different kind replaces the old one; the same kind merges, so partial appearance edits work. */
function mergeWithFrame(base: Patch, patch: Patch): Patch {
  const frame = patch.frame;
  const replace = isObject(frame) && typeof frame.kind === 'string' && isObject(base.frame) && base.frame.kind !== frame.kind;
  return mergePatch(replace ? { ...base, frame: undefined } : base, patch) as Patch;
}

export function hasBackFace(card: Card) {
  return !!card.source.images.back || !!card.backSide;
}

export function patchCardSide(card: Card, back: boolean, patch: Patch): Card {
  if (back) {
    checkKeys(patch, backKeys, 'back side');
    if (!hasBackFace(card)) throw new Error(`${card.fields.name} has no back face.`);
    const backSide = mergeWithFrame(sideState(cardSide(card, true)) as Patch, patch);
    return fail(cardSchema, { ...card, backSide });
  }
  checkKeys(patch, frontKeys, 'card');
  if (isObject(patch.source)) checkKeys(patch.source, sourceKeys, 'card source');
  return fail(cardSchema, mergeWithFrame(card as Patch, patch));
}

export function patchProject(project: Project, patch: Patch): Project {
  checkKeys(patch, projectKeys, 'project');
  return fail(projectSchema, mergeWithFrame(project as Patch, patch));
}

const presetInput = presetSchema.partial({ id: true });
const frameSetInput = frameSetSchema.partial({ id: true });

export function upsertPreset(project: Project, input: unknown): { project: Project; preset: Preset } {
  const preset = fail(presetInput, input);
  const saved: Preset = { ...preset, id: preset.id ?? crypto.randomUUID() };
  const exists = project.presets.some(item => item.id === saved.id);
  const presets = exists ? project.presets.map(item => item.id === saved.id ? saved : item) : [...project.presets, saved];
  return { project: fail(projectSchema, { ...project, presets }), preset: saved };
}

export function deletePreset(project: Project, id: string): Project {
  if (!project.presets.some(item => item.id === id)) throw new Error('Preset not found.');
  const frame = project.frame?.kind === 'preset' && project.frame.id === id ? undefined : project.frame;
  return { ...project, frame, presets: project.presets.filter(item => item.id !== id) };
}

/** Cards that embed the set are refreshed, as the editor does when a color set changes. */
export function upsertFrameSet(project: Project, input: unknown): { project: Project; frameSet: FrameSet } {
  const parsed = fail(frameSetInput, input);
  const frameSet: FrameSet = { ...parsed, id: parsed.id ?? crypto.randomUUID() };
  const sets = project.frameSets ?? [];
  const frameSets = sets.some(item => item.id === frameSet.id) ? sets.map(item => item.id === frameSet.id ? frameSet : item) : [...sets, frameSet];
  const frame = { kind: 'color-set' as const, set: frameSet };
  const cards = project.cards.map(card => ({
    ...card,
    frame: card.frame.kind === 'color-set' && card.frame.set.id === frameSet.id ? frame : card.frame,
    backSide: card.backSide?.frame.kind === 'color-set' && card.backSide.frame.set.id === frameSet.id
      ? { ...card.backSide, frame } : card.backSide
  }));
  return { project: fail(projectSchema, { ...project, frameSets, cards }), frameSet };
}

export function deleteFrameSet(project: Project, id: string): Project {
  if (!project.frameSets?.some(item => item.id === id)) throw new Error('Frame set not found.');
  const frame = project.frame?.kind === 'color-set' && project.frame.id === id ? undefined : project.frame;
  return { ...project, frame, frameSets: project.frameSets.filter(item => item.id !== id) };
}

export type CustomCardInput = { count?: number; fields?: Partial<Card['fields']>; art?: string; orientation?: 'portrait' | 'landscape' };

export function customCard({ count = 1, fields, art, orientation }: CustomCardInput = {}): Card {
  const card = createCard({ ...blankCard, ...(orientation && { orientation }) }, count);
  return fail(cardSchema, { ...card, fields: { ...card.fields, ...fields }, ...(art && { art }) });
}

/** Restore a side to its printing: text, art, frame and tweaks. */
export function resetCardSide(card: Card, back: boolean): Card {
  if (!back) return { ...createCard(card.source, card.count), id: card.id, backSide: card.backSide };
  if (!hasBackFace(card)) throw new Error(`${card.fields.name} has no back face.`);
  return { ...card, backSide: undefined };
}

/** Swap the printing, keeping edited text unless it still matches the old printing, as the editor does. */
export function changePrinting(card: Card, source: Card['source'], keepArt = false): Card {
  const fields = { ...card.fields };
  for (const key of Object.keys(fields) as Array<keyof Card['fields']>) {
    const previous = key === 'name' ? card.source.details?.printedName ?? card.source.name : card.source[key];
    if (card.fields[key] === previous) fields[key] = key === 'name' ? source.details?.printedName ?? source.name : source[key];
  }
  const changed = source.printingId !== card.source.printingId;
  const art = keepArt ? card.art ?? (changed ? card.source.images.art : undefined) : undefined;
  const frame = !card.frameMirror && card.frame.kind === 'printing' ? { kind: 'printing' as const } : card.frame;
  return fail(cardSchema, { ...card, source, fields, frame, art, crop: art ? card.crop : { x: 0, y: 0, zoom: 1 },
    backSide: rebaseBackSide(card, source) });
}

export function copyCardStyle(from: Card, fromBack: boolean, to: Card, toBack: boolean): Card {
  const style = sideFrameSettings(cardSide(from, fromBack));
  if (toBack) {
    if (!hasBackFace(to)) throw new Error(`${to.fields.name} has no back face.`);
    return fail(cardSchema, { ...to, backSide: { ...sideState(cardSide(to, true)), ...style } });
  }
  return fail(cardSchema, { ...to, ...style });
}

export function assetRefs(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    if (assetId.safeParse(value).success) found.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) assetRefs(item, found);
  } else if (isObject(value)) {
    for (const item of Object.values(value)) assetRefs(item, found);
  }
  return found;
}

export function newAssetRefs(before: unknown, after: unknown): string[] {
  const old = assetRefs(before);
  return [...assetRefs(after)].filter(id => !old.has(id));
}

export function summarizeCard(card: Card, index?: number) {
  return {
    ...(index === undefined ? {} : { index }), id: card.id, name: card.fields.name, count: card.count,
    set: card.source.set, number: card.source.number, printingId: card.source.printingId, layout: card.source.layout,
    editable: card.source.editable, frame: card.frame.kind, hasArt: !!card.art, hasBack: hasBackFace(card), modified: isCardModified(card)
  };
}
