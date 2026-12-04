import type { FaceText } from './layouts.ts';

const MANA = /^(?:\{[^{}]+\})+$/;

/** Fills the halves from the sectioned text: `name · mana`, type line and rules of each half, halves separated by a blank line. */
export function parseFaceSections(text: string, base: FaceText[]): FaceText[] | undefined {
  if (base.length < 2) return undefined;
  const blocks = text.replace(/\r/g, '').split(/\n[ \t]*\n/).map(block => block.split('\n').map(line => line.trimEnd()).filter(line => line.trim()));
  if (blocks.length !== 2 || blocks.some(lines => lines.length < 2)) return undefined;
  const faces = blocks.map(([header, type, ...rules], index): FaceText | undefined => {
    const at = header.lastIndexOf(' · ');
    const tail = at >= 0 ? header.slice(at + 3).trim() : '';
    const split = at >= 0 && (MANA.test(tail) || !tail);
    const name = (split ? header.slice(0, at) : header).trim();
    if (!name) return undefined;
    return { ...base[index], name, mana: split ? tail : '', type: type.trim(), rules: rules.join('\n') };
  });
  return faces[0] && faces[1] ? [faces[0], faces[1]] : undefined;
}
