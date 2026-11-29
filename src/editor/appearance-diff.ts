import type { TemplateAppearance, Zones } from '../shared/model.js';

export type AppearanceChangeId = 'font' | 'textColor' | 'cardTextColors' | 'shading' | 'dividers' | 'decorations' | 'symbols' | 'stats' | 'zones' | 'textStyles';
export type AppearanceChange = { id: AppearanceChangeId; keys: (keyof TemplateAppearance)[] };

const appearanceGroups: AppearanceChange[] = [
  { id: 'font', keys: ['fontFamily'] },
  { id: 'textColor', keys: ['textColor'] },
  { id: 'cardTextColors', keys: ['autoTextColors', 'accent'] },
  { id: 'shading', keys: ['shadeColor', 'titleShade', 'rulesShade', 'titleBlur', 'rulesBlur', 'topEffect', 'bottomEffect'] },
  { id: 'dividers', keys: ['divider', 'titleDivider', 'dividerLength', 'dividerWeight', 'dividerPadding', 'dividerAlign', 'dividerStyle', 'titleDividerHideWhen', 'dividerHideWhen'] },
  { id: 'decorations', keys: ['decorations', 'overlay'] },
  { id: 'symbols', keys: ['symbolOverrides'] },
  { id: 'stats', keys: ['statsAppearance'] },
  { id: 'zones', keys: ['zones'] },
  { id: 'textStyles', keys: ['textStyles', 'manaScale'] }
];

/** Drops undefined values, empty arrays and empty objects, and sorts object keys, so equivalent values compare equal. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.length ? value.map(item => canonical(item) ?? null) : undefined;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record).sort().flatMap(key => {
      const item = canonical(record[key]);
      return item === undefined ? [] : [[key, item] as const];
    });
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value;
}

function sameValue(left: unknown, right: unknown) {
  return JSON.stringify(canonical(left) ?? null) === JSON.stringify(canonical(right) ?? null);
}

/** The groups of the frame whose settings differ from the base appearance. */
export function appearanceChanges(current: TemplateAppearance, base: TemplateAppearance): AppearanceChange[] {
  return appearanceGroups
    .filter(group => group.keys.some(key => !sameValue(current[key], base[key])))
    .map(group => ({ id: group.id, keys: [...group.keys] }));
}

/** Sets the given keys back to their base values; a key absent from the base is removed. */
export function restoreAppearanceKeys(current: TemplateAppearance, base: TemplateAppearance,
  keys: readonly (keyof TemplateAppearance)[]): TemplateAppearance {
  const next: Partial<Record<keyof TemplateAppearance, unknown>> = { ...current };
  for (const key of keys) {
    if (base[key] === undefined) delete next[key];
    else next[key] = base[key];
  }
  return next as TemplateAppearance;
}

/** True when any of the given settings differ from the base. */
export function appearanceDiffers(current: TemplateAppearance, base: TemplateAppearance, keys: readonly (keyof TemplateAppearance)[]) {
  return keys.some(key => !sameValue(current[key], base[key]));
}

/** The color flags of one card element: the stats element also owns the flags of its divider and box. */
function elementColorKeys(zone: keyof Zones): string[] {
  return zone === 'stats' ? ['stats', 'statsDivider', 'statsBox'] : [zone];
}

/** True when the position, text style or colors of one card element differ from the base. */
export function elementDiffers(current: TemplateAppearance, base: TemplateAppearance, zone: keyof Zones) {
  if (!sameValue(current.zones[zone], base.zones[zone])) return true;
  if (zone === 'art') return false;
  if (!sameValue(current.textStyles?.[zone], base.textStyles?.[zone])) return true;
  const flags = (appearance: TemplateAppearance) => appearance.autoTextColors as Record<string, boolean | undefined> | undefined;
  if (elementColorKeys(zone).some(key => !sameValue(flags(current)?.[key], flags(base)?.[key]))) return true;
  if (zone === 'title') return !sameValue(current.manaScale, base.manaScale);
  if (zone === 'stats') return !sameValue(current.statsAppearance, base.statsAppearance);
  return false;
}

/** Sets the position, text style and colors of one card element back to the base. */
export function restoreElement(current: TemplateAppearance, base: TemplateAppearance, zone: keyof Zones): TemplateAppearance {
  const next: TemplateAppearance = { ...current, zones: { ...current.zones, [zone]: base.zones[zone] } };
  if (zone === 'art') return next;
  const styles: Record<string, unknown> = { ...next.textStyles };
  if (base.textStyles?.[zone] === undefined) delete styles[zone]; else styles[zone] = base.textStyles[zone];
  next.textStyles = (Object.keys(styles).length ? styles : undefined) as TemplateAppearance['textStyles'];
  const flags: Record<string, boolean | undefined> = { ...next.autoTextColors };
  const baseFlags = base.autoTextColors as Record<string, boolean | undefined> | undefined;
  for (const key of elementColorKeys(zone)) {
    if (baseFlags?.[key] === undefined) delete flags[key]; else flags[key] = baseFlags[key];
  }
  next.autoTextColors = (Object.keys(flags).length ? flags : undefined) as TemplateAppearance['autoTextColors'];
  if (zone === 'title') next.manaScale = base.manaScale;
  if (zone === 'stats') next.statsAppearance = base.statsAppearance;
  return next;
}
