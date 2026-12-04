import { ccURL, ccFontFamily } from '../../shared/reconstruction/source.js';
import { ccFonts, italicVariant, boldVariant } from '../../shared/reconstruction/fonts.js';

const loaded = new Map<string, Promise<void>>();

/** Loads one cardconjurer font face into document.fonts, cached per id. */
function loadFont(id: string): Promise<void> {
  const cached = loaded.get(id);
  if (cached) return cached;
  if (!Object.hasOwn(ccFonts, id)) return Promise.reject(new Error(`Unknown cardconjurer font: ${id}`));
  const { path, style, weight } = ccFonts[id];
  const request = (async () => {
    const face = new FontFace(ccFontFamily(id), `url("${ccURL(path)}")`, {
      style: style ?? 'normal',
      weight: weight ?? 'normal',
    });
    await face.load();
    document.fonts.add(face);
  })().catch(error => {
    loaded.delete(id);
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not load font ${id}: ${message}`);
  });
  loaded.set(id, request);
  return request;
}

/** Loads the given font ids and their italic and bold variants. Rejects when a requested id fails. */
export async function ensureFonts(ids: string[]): Promise<void> {
  const unique = [...new Set(ids)];
  const variants = unique.flatMap(id => [italicVariant(id), boldVariant(id)]).filter((id): id is string => !!id);
  await Promise.all([
    Promise.allSettled(variants.map(id => loadFont(id))),
    ...unique.map(id => loadFont(id))
  ]);
}

/** CSS font-family value for a cardconjurer font id. */
export function fontStack(id: string): string {
  return `"${ccFontFamily(id)}", Georgia, serif`;
}
