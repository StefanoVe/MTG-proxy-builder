import { manaSymbol } from '../mana.ts';
import type { TextRun } from './types.ts';

export type ParseOptions = {
  /** Start with italic on, e.g. for a whole italic box. */
  italic?: boolean;
  /** Wrap parenthesized reminder text before the flavor in italic. Default true. */
  autoReminderItalic?: boolean;
};

/** Rules text followed by flavor text, flavor introduced by the `{flavor}` code. */
export function buildRulesText(rules: string, flavor: string): string {
  const flavorText = flavor.trim() ? flavor : '';
  if (!flavorText) return rules;
  return rules.trim() ? `${rules}\n{flavor}${flavorText}` : `{flavor}${flavorText}`;
}

const tokens = /\{[^{}]*\}|\n|•|[^{}\n•]+|[{}]/g;

/** Port of the code handling in cardconjurer `writeText`; unknown codes stay literal text. */
export function parseCardText(text: string, options: ParseOptions = {}): TextRun[] {
  let source = text.replace(/ - /g, ' — ').replace(/\/\/\//g, '{flavor}').replace(/\/\//g, '{lns}');
  if (options.autoReminderItalic ?? true) {
    const flavorAt = source.search(/\{flavor\}/i);
    const rules = flavorAt >= 0 ? source.slice(0, flavorAt) : source;
    const rest = flavorAt >= 0 ? source.slice(flavorAt) : '';
    source = rules.replace(/\(([^)]+)\)/g, '{i}($1){/i}') + rest;
  }

  const runs: TextRun[] = [];
  let italic = options.italic ?? false;
  let bold = false;
  let color: string | undefined;

  const push = (run: TextRun) => {
    const last = runs.at(-1);
    if (run.kind === 'text' && last?.kind === 'text' && last.italic === run.italic && last.bold === run.bold
      && last.color === run.color) {
      last.text += run.text;
      return;
    }
    runs.push(run);
  };
  const literal = (value: string) => push(color === undefined
    ? { kind: 'text', text: value, italic, bold }
    : { kind: 'text', text: value, italic, bold, color });
  const dropTrailingBreaks = () => {
    while (runs.at(-1)?.kind === 'newline' || runs.at(-1)?.kind === 'softNewline') runs.pop();
  };

  for (const [part] of source.matchAll(tokens)) {
    if (part === '\n') { push({ kind: 'newline' }); continue; }
    if (part === '•') { push({ kind: 'bullet' }); continue; }
    if (!part.startsWith('{') || !part.endsWith('}') || part.length < 3) { literal(part); continue; }
    const inner = part.slice(1, -1);
    const code = inner.toLowerCase();
    if (code === 'i') italic = true;
    else if (code === '/i') italic = false;
    else if (code === 'bold' || inner === 'b') bold = true;
    else if (code === '/bold' || inner === '/b') bold = false;
    else if (code === 'lns' || code === 'linenospace') push({ kind: 'softNewline' });
    else if (code === 'line') push({ kind: 'newline' });
    else if (code === 'bullet') push({ kind: 'bullet' });
    else if (code === '-') literal('—');
    else if (code === 'bar' || code === 'divider' || code === 'flavor') {
      const leading = !runs.some(run => run.kind === 'text' ? run.text.trim() !== '' : run.kind === 'symbol');
      if (code === 'flavor') italic = true;
      if (!leading) {
        dropTrailingBreaks();
        push({ kind: 'flavorBar' });
      }
    } else if (code.startsWith('fontcolor')) color = inner.slice('fontcolor'.length).trim() || undefined;
    else {
      const symbol = manaSymbol(inner);
      if (symbol) push({ kind: 'symbol', symbol });
      else literal(part);
    }
  }
  return runs;
}
