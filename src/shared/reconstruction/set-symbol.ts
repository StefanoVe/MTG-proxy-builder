const rarityLetters: Record<string, string> = {
  common: 'c',
  uncommon: 'u',
  rare: 'r',
  mythic: 'm',
  special: 's',
  bonus: 'b'
};

const letters = new Set(['c', 'u', 'r', 'm', 's', 'b']);

/** Repository path of the official set symbol SVG for a set code and rarity. */
export function setSymbolPath(setCode: string, rarity: string): string {
  const code = setCode.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!code) return '';
  const key = rarity.toLowerCase().trim();
  const letter = rarityLetters[key] ?? (letters.has(key) ? key : 'c');
  return `img/setSymbols/official/${code}-${letter}.svg`;
}
