import type { StatsAppearance, TemplateAppearance } from '../shared/model.js';
import type { MessageKey } from '../shared/i18n.js';
import { VisualChoice } from './VisualChoice.js';
import type { VisualOption } from './VisualChoice.js';
import { useI18n } from './i18n.js';
import './symbols.css';

type Mode = 'text' | 'card' | 'custom' | 'auto' | 'values' | 'none';
type StatsColor = 'ink' | 'ruleColor' | 'borderColor' | 'fill' | 'outline';
type Row = {
  label: MessageKey; modes: Mode[];
  mode: (appearance: TemplateAppearance) => Mode;
  color?: (appearance: TemplateAppearance) => string;
  /** The color the non-custom default shows, for the tile preview. */
  base?: (appearance: TemplateAppearance) => string;
  set: (appearance: TemplateAppearance, mode: Mode, color?: string) => TemplateAppearance;
};
const modeLabels: Record<Mode, MessageKey> = {
  text: 'elementColorText', card: 'elementColorCard', custom: 'custom', auto: 'colorAutomatic',
  values: 'elementColorValues', none: 'elementColorNone'
};

function textRow(area: 'title' | 'type' | 'rules' | 'artist', label: MessageKey): Row {
  return {
    label, modes: ['text', 'card'],
    mode: appearance => appearance.autoTextColors?.[area] ? 'card' : 'text',
    set: (appearance, mode) => ({ ...appearance, autoTextColors: { ...appearance.autoTextColors, [area]: mode === 'card' } })
  };
}

function setStats(appearance: TemplateAppearance, key: StatsColor, color: string | undefined): TemplateAppearance {
  const stats: StatsAppearance = { ...appearance.statsAppearance, [key]: color };
  if (color === undefined) delete stats[key];
  return { ...appearance, statsAppearance: Object.keys(stats).length ? stats : undefined };
}

/** A stats color: the first mode keeps the default, `card` sets the flag, `custom` stores the color. */
function statsRow(key: StatsColor, label: MessageKey, modes: Mode[], fallback: (appearance: TemplateAppearance) => string,
  card?: 'stats' | 'statsDivider' | 'statsBox'): Row {
  return {
    label, modes,
    mode: appearance => card && appearance.autoTextColors?.[card] ? 'card'
      : appearance.statsAppearance?.[key] ? 'custom' : modes[0],
    color: appearance => appearance.statsAppearance?.[key] ?? fallback(appearance),
    base: fallback,
    set: (appearance, mode, color) => {
      const next = card ? { ...appearance, autoTextColors: { ...appearance.autoTextColors, [card]: mode === 'card' } } : appearance;
      return setStats(next, key, mode === 'custom' ? color ?? fallback(appearance) : undefined);
    }
  };
}

const textRows: Row[] = [
  textRow('title', 'cardColorTitle'), textRow('type', 'cardColorType'),
  textRow('rules', 'cardColorRules'), textRow('artist', 'cardColorArtist'),
  {
    label: 'cardColorDividers', modes: ['card', 'custom'],
    mode: appearance => appearance.accent ? 'custom' : 'card',
    color: appearance => appearance.accent ?? '#fff8ea',
    base: () => '#fff8ea',
    set: (appearance, mode, color) => ({ ...appearance, accent: mode === 'custom' ? color ?? appearance.accent ?? '#fff8ea' : undefined })
  }
];
const statsRows: Row[] = [
  statsRow('ink', 'cardColorStatsValues', ['text', 'card', 'custom'], appearance => appearance.textColor, 'stats'),
  statsRow('ruleColor', 'cardColorStatsDivider', ['values', 'card', 'custom'],
    appearance => appearance.statsAppearance?.ink ?? appearance.textColor, 'statsDivider'),
  statsRow('borderColor', 'cardColorStatsBox', ['auto', 'card', 'custom'], () => '#302b25', 'statsBox'),
  statsRow('fill', 'elementColorStatsFill', ['auto', 'custom'], () => '#faf6ed'),
  statsRow('outline', 'elementColorStatsOutline', ['none', 'custom'], () => '#000000')
];

const cardSwatch = 'conic-gradient(#f2eccb, #3d7fb8, #3a332f, #c24a37, #3f8a52, #f2eccb)';

function Swatch({ background, none = false }: { background: string; none?: boolean }) {
  return <span className={`element-color-swatch${none ? ' is-none' : ''}`} style={none ? undefined : { background }} />;
}

export function ElementColorsEditor({ appearance, change }: {
  appearance: TemplateAppearance;
  change: (update: (appearance: TemplateAppearance) => TemplateAppearance) => void;
}) {
  const { t } = useI18n();
  function rowLabel(row: Row, mode: Mode) {
    // The default stats border follows a custom text divider color.
    if (row.label === 'cardColorStatsBox' && mode === 'auto' && appearance.accent) return t('elementColorDividers');
    return t(modeLabels[mode]);
  }
  function swatch(row: Row, mode: Mode) {
    if (mode === 'card') return <Swatch background={cardSwatch} />;
    if (mode === 'none') return <Swatch background="" none />;
    if (mode === 'custom') return <Swatch background={row.color?.(appearance) ?? appearance.textColor} />;
    if (mode === 'text') return <Swatch background={appearance.textColor} />;
    if (mode === 'values') return <Swatch background={appearance.statsAppearance?.ink ?? appearance.textColor} />;
    if (row.label === 'cardColorStatsBox' && appearance.accent) return <Swatch background={appearance.accent} />;
    return <Swatch background={row.base?.(appearance) ?? appearance.textColor} />;
  }
  const group = (legend: MessageKey, rows: Row[]) => <fieldset className="editor-group element-colors">
    <legend>{t(legend)}</legend>
    {rows.map(row => {
      const mode = row.mode(appearance);
      const label = t(row.label);
      const options: VisualOption<Mode>[] = row.modes.map(option => ({ value: option, label: rowLabel(row, option), visual: swatch(row, option) }));
      return <div className="element-color-row" key={row.label}>
        <VisualChoice label={label} value={mode} options={options} onChange={next => change(current => row.set(current, next))} />
        {mode === 'custom' && row.color && <input type="color" aria-label={t('elementColorPick', { name: label })} value={row.color(appearance)}
          onChange={event => { const color = event.target.value; change(current => row.set(current, 'custom', color)); }} />}
      </div>;
    })}
  </fieldset>;
  return <>
    {group('cardColorGroupText', textRows)}
    {group('cardColorGroupStats', statsRows)}
  </>;
}
