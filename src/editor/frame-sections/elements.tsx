import type { FrameTextArea, Zones } from '../../shared/model.js';
import type { MessageKey } from '../../shared/i18n.js';
import { defaultFrameTextAlign, defaultFrameTextSizes } from '../../shared/templates.js';
import type { IconName } from '../Icon.js';
import { ZoneFields } from '../Inspector.js';
import { ElementColors } from '../ElementColorsEditor.js';
import type { ElementColorId } from '../ElementColorsEditor.js';
import { StatsEditor } from '../StatsEditor.js';
import { VisualChoice } from '../VisualChoice.js';
import type { VisualOption } from '../VisualChoice.js';
import { alignChoices, sizeChoices } from '../frame-controls.js';
import { elementDiffers, restoreElement } from '../appearance-diff.js';
import { ElementFont } from './element-font.js';
import type { SectionBuilder } from './types.js';

type Element = { zone: keyof Zones; title: MessageKey; icon: IconName; keywords: string };

/** The card elements, in the order of the sidebar. An element added here gets its own panel. */
const elements: Element[] = [
  { zone: 'art', title: 'art', icon: 'art', keywords: 'illustrazione immagine artwork posizione dimensione art illustration position size' },
  { zone: 'title', title: 'zoneName', icon: 'text', keywords: 'nome titolo costo di mana allineamento dimensione colore name title mana cost alignment size color' },
  { zone: 'type', title: 'type', icon: 'text', keywords: 'tipo riga del tipo allineamento colore type line alignment color' },
  { zone: 'rules', title: 'zoneRules', icon: 'text', keywords: 'regole testo corpo dimensione allineamento colore rules text body size alignment color' },
  { zone: 'artist', title: 'zoneSignature', icon: 'text', keywords: 'firma artista illustratore dimensione colore signature artist credit size color' },
  { zone: 'stats', title: 'stats', icon: 'stats', keywords: 'statistiche forza costituzione lealtà difesa valori bordo sfondo contorno stats power toughness loyalty defense values border background outline' }
];
const colorIds: Partial<Record<keyof Zones, ElementColorId[]>> = {
  title: ['title'], type: ['type'], rules: ['rules'], artist: ['artist'],
  stats: ['statsValues', 'statsDivider', 'statsBox', 'statsFill', 'statsOutline']
};

export const elementSections: SectionBuilder[] = elements.map(({ zone, title, icon, keywords }): SectionBuilder =>
  ctx => {
    const { t, tab, appearance, defaultAppearance, patch, change, editTextStyle, updateZone, statsSample, setStatsSample } = ctx;
    const textArea: FrameTextArea | undefined = zone === 'art' ? undefined : zone;
    const artistBase = tab === 'custom' ? 20 : defaultFrameTextSizes.artist;
    const baseSize = textArea === 'artist' ? artistBase : textArea && textArea !== 'stats' ? defaultFrameTextSizes[textArea] : 0;
    const manaScaleChoices: VisualOption<number>[] = [100, 80, 65, 50].map(value => ({
      value, label: `${value}%`, visual: <span className="editor-aa" style={{ fontSize: Math.round(value * 0.15) }} aria-hidden="true">{value}</span>
    }));
    return {
      id: `element:${zone}`, group: 'elements', title: t(title), icon, help: t('editorHelpElement'), keywords, zone,
      guide: { kind: 'zone', zone },
      changed: elementDiffers(appearance, defaultAppearance, zone),
      restore: (current, base) => restoreElement(current, base, zone),
      body: <div className="editor-stack">
        <details className="editor-exact">
          <summary>{t('editorExactValues')}</summary>
          <ZoneFields rect={appearance.zones[zone]} update={rect => updateZone(zone, rect)} />
          <p className="muted editor-help">{t('resizeZoneHelp')}</p>
        </details>
        {textArea && <VisualChoice label={t('horizontalAlignment')} value={appearance.textStyles?.[textArea]?.align ?? defaultFrameTextAlign(textArea)}
          options={alignChoices(t)} onChange={align => editTextStyle(textArea, { align })} />}
        {textArea && textArea !== 'stats' && <VisualChoice label={t('maxTextSize')}
          value={appearance.textStyles?.[textArea]?.size ?? baseSize} options={sizeChoices(t, baseSize)}
          custom={{ min: 8, max: 96, unit: 'px' }} help={t('rulesTextSizeHelp')} onChange={size => editTextStyle(textArea, { size })} />}
        {textArea && <ElementFont area={textArea} ctx={ctx} />}
        {zone === 'title' && <VisualChoice label={t('manaCostSize')} value={appearance.manaScale ?? 100}
          options={manaScaleChoices} custom={{ min: 30, max: 100, unit: '%' }}
          onChange={scale => patch({ manaScale: scale >= 100 ? undefined : Math.max(30, Math.round(scale)) })} />}
        {zone === 'stats' && <StatsEditor key={tab} sample={statsSample} setSample={setStatsSample} value={appearance.statsAppearance} colors={false}
          baseSize={appearance.textStyles?.stats?.size} change={statsAppearance => patch({ statsAppearance })} />}
        {zone === 'stats'
          ? <ElementColors ids={colorIds.stats!} legend="editorColors" appearance={appearance} change={change} />
          : colorIds[zone] && <ElementColors ids={colorIds[zone]!} label="editorColors" appearance={appearance} change={change} />}
      </div>
    };
  });
