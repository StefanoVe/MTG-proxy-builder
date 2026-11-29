import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { MessageKey } from '../shared/i18n.js';
import type { TemplateAppearance, TemplateEffect } from '../shared/model.js';
import { effectExtent } from './template-effects.js';
import { VisualChoice } from './VisualChoice.js';
import type { VisualOption } from './VisualChoice.js';
import { useI18n } from './i18n.js';

export type Translate = (key: MessageKey) => string;
export type Align = 'left' | 'center' | 'right';

export const reachLabels: [TemplateEffect['anchor'], MessageKey][] = [
  ['title', 'editorReachName'], ['type', 'editorReachType'], ['rules', 'editorReachRules'], ['manual', 'editorReachFree']
];
export const strengthLevels: [number, MessageKey][] = [[0, 'editorNone'], [40, 'editorLight'], [70, 'editorMedium'], [96, 'editorStrong']];
export const blurLevels: [number, MessageKey][] = [[0, 'editorNone'], [4, 'editorLight'], [10, 'editorMedium'], [20, 'editorStrong']];
export const lengthLevels: [number, MessageKey][] = [[30, 'editorShort'], [60, 'editorMedium'], [100, 'editorFull']];
export const thicknessLevels = [1, 2, 4, 6];
export const distanceLevels: [number, MessageKey][] = [[3, 'editorNear'], [6, 'editorNormal'], [12, 'editorWide'], [24, 'editorWider']];
export const opacityLevels = [25, 50, 75, 100];
export type ShadingConfig = {
  effect: 'topEffect' | 'bottomEffect'; shade: 'titleShade' | 'rulesShade'; blur: 'titleBlur' | 'rulesBlur';
  title: MessageKey; strength: MessageKey;
};
export const shadingGroups: ShadingConfig[] = [
  { effect: 'topEffect', shade: 'titleShade', blur: 'titleBlur', title: 'topShading', strength: 'topEffectShade' },
  { effect: 'bottomEffect', shade: 'rulesShade', blur: 'rulesBlur', title: 'bottomShading', strength: 'bottomEffectShade' }
];
export const fadeSegments = [.15, .4, .75, 1, 1, .75, .4, .15];

/** A 40 px preview of a divider stroke. */
export function strokeSample(style: string) {
  return <svg className="stroke-sample" width="40" height="8" viewBox="0 0 40 8" aria-hidden="true" focusable="false">
    {style === 'dashed' && <line x1="0" y1="4" x2="40" y2="4" stroke="currentColor" strokeWidth="2" strokeDasharray="6 4" />}
    {style === 'fade' && fadeSegments.map((opacity, index) =>
      <rect key={index} x={index * 5} y="3" width="5" height="2" fill="currentColor" opacity={opacity} />)}
    {style !== 'dashed' && style !== 'fade' && <rect x="0" y="3" width="40" height="2" fill="currentColor" />}
  </svg>;
}

// Visuals for the tiles. Each one shows the value it stands for.

/** A light card with a shading that starts at full strength at the top and fades out. */
export function StrengthVisual({ strength }: { strength: number }) {
  const id = `editor-shade-${Math.round(strength * 100)}`;
  return <svg width="24" height="34" viewBox="0 0 24 34" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#141820" stopOpacity={strength} />
        <stop offset="1" stopColor="#141820" stopOpacity="0" />
      </linearGradient>
    </defs>
    <rect x="0.5" y="0.5" width="23" height="33" rx="2" fill="#d9d2c3" />
    <rect x="0.5" y="0.5" width="23" height="33" rx="2" fill={`url(#${id})`} />
  </svg>;
}

/** A card outline with the shaded band at one edge; `dashed` marks a free, hand-drawn band. */
export function ReachVisual({ edge, extent, dashed }: { edge: 'top' | 'bottom'; extent: number; dashed: boolean }) {
  const height = 32 * Math.min(100, Math.max(0, extent)) / 100;
  const y = edge === 'top' ? 1 : 33 - height;
  return <svg width="24" height="34" viewBox="0 0 24 34" aria-hidden="true" focusable="false">
    <rect x="0.5" y="0.5" width="23" height="33" rx="2" fill="none" stroke="currentColor" strokeOpacity="0.5" />
    <rect x="1" y={y} width="22" height={height} fill={dashed ? 'none' : 'currentColor'} fillOpacity="0.35"
      stroke={dashed ? 'currentColor' : 'none'} strokeDasharray={dashed ? '2 2' : undefined} />
  </svg>;
}

export function BlurVisual({ blur }: { blur: number }) {
  const id = `editor-blur-${blur}`;
  return <svg width="40" height="28" viewBox="0 0 40 28" aria-hidden="true" focusable="false">
    {blur > 0 && <defs><filter id={id} x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation={Math.min(4, blur / 3)} />
    </filter></defs>}
    <rect x="8" y="6" width="24" height="16" rx="2" fill="currentColor" filter={blur > 0 ? `url(#${id})` : undefined} />
  </svg>;
}

export function LengthVisual({ length }: { length: number }) {
  return <svg width="40" height="12" viewBox="0 0 40 12" aria-hidden="true" focusable="false">
    <line x1="0" x2="40" y1="6" y2="6" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
    <line x1="0" x2={40 * Math.min(100, length) / 100} y1="6" y2="6" stroke="currentColor" strokeWidth="2" />
  </svg>;
}

export function ThicknessVisual({ thickness }: { thickness: number }) {
  return <svg width="40" height="14" viewBox="0 0 40 14" aria-hidden="true" focusable="false">
    <rect x="0" y={(14 - thickness) / 2} width="40" height={thickness} fill="currentColor" />
  </svg>;
}

/** A line of text, the divider and a line of text again, with the gap set by the distance. */
export function DistanceVisual({ distance }: { distance: number }) {
  const gap = Math.min(10, 2 + distance / 3);
  return <svg width="40" height="32" viewBox="0 0 40 32" aria-hidden="true" focusable="false">
    <rect x="4" y="2" width="32" height="3" rx="1" fill="currentColor" opacity="0.5" />
    <rect x="0" y={5 + gap} width="40" height="1.5" fill="currentColor" />
    <rect x="4" y={6.5 + 2 * gap} width="32" height="3" rx="1" fill="currentColor" opacity="0.5" />
  </svg>;
}

export function AlignVisual({ align }: { align: Align }) {
  const bars = [28, 18, 24];
  return <svg width="40" height="14" viewBox="0 0 40 14" aria-hidden="true" focusable="false">
    {bars.map((width, index) => <rect key={index} x={align === 'left' ? 0 : align === 'right' ? 40 - width : (40 - width) / 2}
      y={index * 5} width={width} height="3" rx="1" fill="currentColor" />)}
  </svg>;
}

/** A checkerboard with a white layer on top, at the given opacity. */
export function OpacityVisual({ opacity }: { opacity: number }) {
  const squares: ReactNode[] = [];
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 8; column++) {
      squares.push(<rect key={`${row}-${column}`} x={column * 5} y={row * 7} width="5" height="7" fill={(row + column) % 2 ? '#5b616c' : '#2c3038'} />);
    }
  }
  return <svg width="40" height="28" viewBox="0 0 40 28" aria-hidden="true" focusable="false">
    {squares}
    <rect width="40" height="28" fill="#ffffff" opacity={opacity} />
  </svg>;
}

export function strengthChoices(t: Translate): VisualOption<number>[] {
  return strengthLevels.map(([value, key]) => ({ value, label: t(key), visual: <StrengthVisual strength={value / 100} /> }));
}

export function blurChoices(t: Translate): VisualOption<number>[] {
  return blurLevels.map(([value, key]) => ({ value, label: t(key), visual: <BlurVisual blur={value} /> }));
}

export function alignChoices(t: Translate): VisualOption<Align>[] {
  const labels: [Align, MessageKey][] = [['left', 'left'], ['center', 'center'], ['right', 'right']];
  return labels.map(([value, key]) => ({ value, label: t(key), visual: <AlignVisual align={value} /> }));
}

/** Three sizes of "Aa": the default size of the area, and 20 % smaller and larger. */
export function sizeChoices(t: Translate, base: number): VisualOption<number>[] {
  const sizes: [number, MessageKey, number][] = [
    [Math.round(base * 0.8), 'editorSmall', 11], [base, 'editorNormal', 15], [Math.round(base * 1.2), 'editorLarge', 19]
  ];
  return sizes.map(([value, key, fontSize]) => ({
    value, label: t(key), visual: <span className="editor-aa" style={{ fontSize }} aria-hidden="true">Aa</span>
  }));
}

export function ColorControl({ label, value, change }: { label: string; value: string; change: (color: string) => void }) {
  return <label className="color-field template-color">
    {label}<input type="color" value={value} onChange={event => change(event.target.value)} />
  </label>;
}

/** A numeric value typed exactly, for the cases where the tiles are not enough. */
export function ExactInput({ label, value, min, max, unit, change }: {
  label: string; value: number; min: number; max: number; unit: string; change: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  function commit() {
    if (!draft.trim()) { setDraft(String(value)); return; }
    const number = Number(draft.replace(',', '.'));
    if (!Number.isFinite(number)) { setDraft(String(value)); return; }
    const next = Math.round(Math.min(max, Math.max(min, number)));
    change(next);
    setDraft(String(next));
  }
  return <label className="visual-choice-custom editor-exact-row">
    <span>{label}</span>
    <input type="number" inputMode="decimal" min={min} max={max} step={1} value={draft} onChange={event => setDraft(event.target.value)}
      onBlur={commit} onKeyDown={event => {
        if (event.key === 'Enter') commit();
        if (event.key === 'Escape') setDraft(String(value));
      }} />
    <span className="visual-choice-unit">{unit}</span>
  </label>;
}

/** Shading behind the top or bottom text area: its strength, how far it reaches and how much the artwork is blurred. */
export function ShadingGroup({ config, appearance, patch }: {
  config: ShadingConfig; appearance: TemplateAppearance; patch: (values: Partial<TemplateAppearance>) => void;
}) {
  const { t } = useI18n();
  const { effect, shade, blur } = config;
  const settings = appearance[effect];
  const anchor = settings?.anchor ?? 'manual';
  const edge = effect === 'topEffect' ? 'top' : 'bottom';
  const withEffect = (next: TemplateEffect | undefined): TemplateAppearance =>
    effect === 'topEffect' ? { ...appearance, topEffect: next } : { ...appearance, bottomEffect: next };
  const reachOptions: VisualOption<TemplateEffect['anchor']>[] = reachLabels.map(([value, key]) => ({
    value, label: t(key),
    visual: <ReachVisual edge={edge} dashed={value === 'manual'}
      extent={Math.round(effectExtent(withEffect({ anchor: value, height: settings?.height }), effect))} />
  }));
  function chooseReach(next: TemplateEffect['anchor']) {
    patch({ [effect]: next === 'manual'
      ? { anchor: next, height: settings?.height ?? Math.round(effectExtent(appearance, effect)) }
      : { ...settings, anchor: next } });
  }
  return <fieldset className="editor-group">
    <legend>{t(config.title)}</legend>
    <VisualChoice label={t(config.strength)} value={Math.round(appearance[shade] * 100)} options={strengthChoices(t)}
      custom={{ min: 0, max: 100, unit: '%' }} onChange={value => patch({ [shade]: value / 100 })} />
    <VisualChoice label={t('editorReach')} value={anchor} options={reachOptions} help={t('editorReachHint')} onChange={chooseReach} />
    {anchor === 'manual' && <ExactInput label={t('editorReachHeight')} value={Math.round(effectExtent(appearance, effect))}
      min={0} max={100} unit="%" change={height => patch({ [effect]: { anchor: 'manual', height } })} />}
    <VisualChoice label={t('editorBlurArtwork')} value={appearance[blur] ?? 0} options={blurChoices(t)}
      custom={{ min: 0, max: 32, unit: 'px' }} onChange={value => patch({ [blur]: value })} />
  </fieldset>;
}

/** The two divider switches: the setting that turns it on, the one that hides it conditionally, and its label. */
export const dividerToggles = [
  ['titleDivider', 'titleDividerHideWhen', 'belowTitle'],
  ['divider', 'dividerHideWhen', 'aboveRules']
] as const;

/** A miniature card with the area of an element drawn on it. */
export function ZoneMini({ rect }: { rect: { x: number; y: number; w: number; h: number } }) {
  return <svg className="editor-zone-mini" width="18" height="26" viewBox="0 0 100 140" aria-hidden="true" focusable="false">
    <rect x="2" y="2" width="96" height="136" rx="8" fill="none" stroke="currentColor" strokeOpacity="0.5" strokeWidth="5" />
    <rect x={rect.x} y={rect.y * 1.4} width={rect.w} height={Math.max(8, rect.h * 1.4)} rx="3" fill="currentColor" />
  </svg>;
}
