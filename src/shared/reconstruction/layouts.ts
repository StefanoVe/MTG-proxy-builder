export type FaceText = { name: string; mana: string; type: string; rules: string; flavor: string; power: string; toughness: string };

const ROMAN_VALUES: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
const ROMAN_NUMERAL = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
const ROMAN_TABLE: Array<[number, string]> = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

const COST_LINE = /^\[?\s*([+\-−–]\s?(?:\d+|X)|0)\s*\]?\s*:\s*(.*)$/;
const CHAPTER_LINE = /^([IVXLC]+(?:\s*,\s*[IVXLC]+)*)\s*[—–-]\s*(.*)$/;
const LEVEL_LINE = /^(.+?)\s*:\s*Level\s+(\d+)\s*$/;
const LEVELER_HEADER = /^LEVEL\s+(.+)$/;
const LEVELER_PT = /^\S*\d\S*\/\S*\d\S*$/;
const PROTOTYPE_LINE = /^Prototype\s+((?:\{[^}]*\})+)\s*[—–-]\s*(\S+)(?:\s+(\(.*\)))?$/;

function splitLines(text: string): string[] {
  return text.split('\n').map((line) => line.trim()).filter((line) => line.length > 0);
}

function appendLine(text: string, line: string): string {
  return text ? `${text}\n${line}` : line;
}

function normalizeCost(raw: string): string {
  return raw.replace(/[−–]/g, '-').replace(/[\[\]\s]/g, '');
}

export function romanToNumber(s: string): number {
  if (!s || !ROMAN_NUMERAL.test(s)) return 0;
  let total = 0;
  let prev = 0;
  for (let i = s.length - 1; i >= 0; i--) {
    const value = ROMAN_VALUES[s[i]];
    total += value < prev ? -value : value;
    prev = value;
  }
  return total;
}

export function numberToRoman(n: number): string {
  if (!Number.isInteger(n) || n <= 0) return '';
  let rest = n;
  let out = '';
  for (const [value, symbol] of ROMAN_TABLE) {
    while (rest >= value) {
      out += symbol;
      rest -= value;
    }
  }
  return out;
}

export function planeswalkerAbilities(rules: string): { static?: string; abilities: Array<{ cost: string; text: string }> } {
  const statics: string[] = [];
  const abilities: Array<{ cost: string; text: string }> = [];
  for (const line of splitLines(rules)) {
    const match = COST_LINE.exec(line);
    if (match) {
      abilities.push({ cost: normalizeCost(match[1]), text: match[2] });
    } else if (abilities.length > 0) {
      const last = abilities[abilities.length - 1];
      last.text = appendLine(last.text, line);
    } else {
      statics.push(line);
    }
  }
  return statics.length > 0 ? { static: statics.join('\n'), abilities } : { abilities };
}

export function sagaChapters(rules: string): { reminder: string; chapters: Array<{ numbers: number[]; text: string }> } {
  const lines = splitLines(rules);
  const reminder = lines[0]?.startsWith('(') ? (lines.shift() ?? '') : '';
  const chapters: Array<{ numbers: number[]; text: string }> = [];
  for (const line of lines) {
    const match = CHAPTER_LINE.exec(line);
    if (match) {
      chapters.push({ numbers: match[1].split(',').map((part) => romanToNumber(part.trim())), text: match[2] });
    } else if (chapters.length > 0) {
      const last = chapters[chapters.length - 1];
      last.text = appendLine(last.text, line);
    }
  }
  return { reminder, chapters };
}

export function classLevels(rules: string): { reminder: string; levels: Array<{ level: number; cost: string; text: string }> } {
  const lines = splitLines(rules);
  const reminder = lines[0]?.startsWith('(') ? (lines.shift() ?? '') : '';
  const levels: Array<{ level: number; cost: string; lines: string[] }> = [{ level: 1, cost: '', lines: [] }];
  for (const line of lines) {
    const match = LEVEL_LINE.exec(line);
    if (match) {
      levels.push({ level: Number(match[2]), cost: match[1].trim(), lines: [] });
    } else {
      levels[levels.length - 1].lines.push(line);
    }
  }
  return {
    reminder,
    levels: levels.map((l) => ({ level: l.level, cost: l.cost, text: l.lines.join('\n') })),
  };
}

export function levelerBands(rules: string, power: string, toughness: string): { header: string; basePT: string; bands: Array<{ range: string; pt: string; text: string }> } {
  const header: string[] = [];
  const raw: Array<{ range: string; body: string[] }> = [];
  for (const line of splitLines(rules)) {
    const match = LEVELER_HEADER.exec(line);
    if (match) {
      raw.push({ range: match[1].trim(), body: [] });
    } else if (raw.length > 0) {
      raw[raw.length - 1].body.push(line);
    } else {
      header.push(line);
    }
  }
  const bands = raw.map((band) => {
    const hasPT = band.body.length > 0 && LEVELER_PT.test(band.body[0]);
    return {
      range: band.range,
      pt: hasPT ? band.body[0] : '',
      text: (hasPT ? band.body.slice(1) : band.body).join('\n'),
    };
  });
  return { header: header.join('\n'), basePT: faceStats({ power, toughness }), bands };
}

export function faceStats(face: { power: string; toughness: string }): string {
  const power = face.power.trim();
  const toughness = face.toughness.trim();
  return power && toughness ? `${power}/${toughness}` : '';
}

export function pairFaces(faces: FaceText[] | undefined, fallback: FaceText): { first: FaceText; second?: FaceText } {
  if (faces && faces.length >= 2) return { first: faces[0], second: faces[1] };
  return { first: faces?.[0] ?? fallback };
}

export function prototypeParts(rules: string): { cost: string; pt: string; reminder: string; rules: string } {
  const lines = rules.split('\n');
  const match = PROTOTYPE_LINE.exec(lines[0].trim());
  if (!match) return { cost: '', pt: '', reminder: '', rules };
  return {
    cost: match[1],
    pt: match[2],
    reminder: match[3] ?? '',
    rules: splitLines(lines.slice(1).join('\n')).join('\n'),
  };
}

export function sagaAbilityHeights(texts: string[], available: number): number[] {
  if (texts.length === 0) return [];
  const minHeight = available * 0.15;
  const availableHeight = available - minHeight * texts.length;
  const counts = texts.map((text) => text.replace(/\([^)]*\)/g, '').trim().split(/\s+/).length);
  const totalWords = counts.reduce((sum, count) => sum + count, 0);
  return counts.map((count) => minHeight + (count / totalWords) * availableHeight);
}
