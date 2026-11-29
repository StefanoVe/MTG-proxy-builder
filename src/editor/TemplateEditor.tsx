import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { MessageKey } from '../shared/i18n.js';
import { isTemplate, templateNames } from '../shared/model.js';
import type { Card, FrameTextArea, FrameTextStyle, Template, TemplateAppearance, Zones } from '../shared/model.js';
import { templateAppearance } from '../shared/templates.js';
import type { CustomFrame } from '../shared/templates.js';
import { Icon } from './Icon.js';
import { FrameThumbnail } from './FramePicker.js';
import type { StatsSample } from './StatsEditor.js';
import { ConfirmDialog } from './ConfirmDialog.js';
import { TabList } from './TabList.js';
import type { TabItem } from './TabList.js';
import { useI18n } from './i18n.js';
import { appearanceChanges, restoreAppearanceKeys } from './appearance-diff.js';
import type { AppearanceChangeId } from './appearance-diff.js';
import { ZoneMini } from './frame-controls.js';
import { buildSections } from './frame-sections/registry.js';
import type { AppearanceUpdate, FrameGuide, SectionGroup } from './frame-sections/types.js';
import { useDecorationLayers } from './frame-sections/useDecorationLayers.js';
import './template-editor.css';

export type FrameEditorTab = Template | 'custom';
export type EditorPreviewState = {
  statsSample: StatsSample;
  /** Guide to show on the stage preview and edit by dragging. */
  guide?: FrameGuide;
};

const changeLabels: Record<AppearanceChangeId, MessageKey> = {
  font: 'changeFont', textColor: 'changeTextColor', cardTextColors: 'changeCardTextColors', shading: 'changeShading',
  dividers: 'changeDividers', decorations: 'changeDecorations', symbols: 'changeSymbols', stats: 'changeStats',
  zones: 'changeZones', textStyles: 'changeTextStyles'
};

const sectionGroups: { id: SectionGroup; title: MessageKey }[] = [
  { id: 'global', title: 'editorGroupGlobal' }, { id: 'elements', title: 'editorGroupElements' }, { id: 'advanced', title: 'editorGroupAdvanced' }
];

function normalizeSearch(value: string) {
  return value.toLocaleLowerCase('it').normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, ' ');
}

export function TemplateEditor({ tab, selectTab, appearance, defaultAppearance, customFrame, customControls, reset, cards, sampleCard, fonts, change,
  saving, saveError, retry, close, onPreview, previewControls, requestedZone }: {
  tab: FrameEditorTab; selectTab: (tab: FrameEditorTab) => void;
  appearance: TemplateAppearance;
  /** Appearance the reset/diff compares against (the template or set default). */
  defaultAppearance: TemplateAppearance;
  customFrame?: CustomFrame; customControls?: ReactNode; reset: () => void;
  cards: Card[];
  /** A card used to draw the thumbnails of the frame tiles. */
  sampleCard?: Card;
  fonts: string[]; change: (update: AppearanceUpdate) => void;
  saving: boolean; saveError: string; retry: () => void;
  close: () => void;
  onPreview: (state: EditorPreviewState) => void;
  /** Sample selectors for the stage preview, shown under "Anteprima". */
  previewControls?: ReactNode;
  /** When the user clicks an element on the stage preview; open that element's section. */
  requestedZone?: { zone: keyof Zones; nonce: number };
}) {
  const { t } = useI18n();
  const [section, setSection] = useState('essentials');
  const [query, setQuery] = useState('');
  const [changesOpen, setChangesOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [statsSample, setStatsSample] = useState<StatsSample>('card');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const listId = useId();
  const panelId = useId();
  const changesId = useId();
  // The frame tiles redraw a whole card, so the active tile waits until the edits settle.
  const [tileAppearance, setTileAppearance] = useState(appearance);
  useEffect(() => {
    const timer = window.setTimeout(() => setTileAppearance(appearance), 400);
    return () => window.clearTimeout(timer);
  }, [appearance]);

  function patch(values: Partial<TemplateAppearance>) {
    change(previous => ({ ...previous, ...values }));
  }
  const layers = useDecorationLayers({ appearance, patch, change });
  const { removingLayer, uploading } = layers;

  const changes = useMemo(() => appearanceChanges(appearance, defaultAppearance), [appearance, defaultAppearance]);
  const showSections = tab !== 'custom' || !!customFrame;
  const queryTerms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const count = cards.filter(card => {
    const frame = card.frame;
    if (!card.source.editable) return false;
    if (tab !== 'custom') return frame.kind === 'template' && frame.template === tab;
    if (customFrame?.kind === 'color-set') return frame.kind === 'color-set' && frame.set.id === customFrame.set.id;
    return customFrame?.kind === 'custom' && frame.kind === 'custom' && frame.appearance === customFrame.appearance && frame.asset === customFrame.asset;
  }).length;

  const tileCard = (id: FrameEditorTab): Card | undefined => {
    if (!sampleCard) return undefined;
    if (id === 'custom') return customFrame && { ...sampleCard, frameOverride: true, frame: customFrame };
    const frame: Card['frame'] = {
      kind: 'template', template: id,
      appearance: id === tab ? tileAppearance : templateAppearance({ kind: 'template', template: id })
    };
    return { ...sampleCard, frameOverride: true, frame };
  };
  const frameTabs: TabItem<FrameEditorTab>[] = [
    ...Object.keys(templateNames).filter(isTemplate).map(id => ({
      id, label: t(templateNames[id]), visual: <FrameThumbnail card={tileCard(id)} icon="card" />
    })),
    { id: 'custom', label: t('customFrames'), visual: <FrameThumbnail card={tileCard('custom')} icon="frames" /> }
  ];

  function chooseTab(next: FrameEditorTab) {
    if (next === tab) return;
    layers.clear();
    selectTab(next);
  }

  function editTextStyle(area: FrameTextArea, style: FrameTextStyle) {
    change(previous => ({ ...previous, textStyles: {
      ...previous.textStyles, [area]: { ...previous.textStyles?.[area], ...style }
    } }));
  }

  function updateZone(zoneName: keyof Zones, rect: Zones[keyof Zones]) {
    change(previous => ({ ...previous, zones: { ...previous.zones, [zoneName]: rect } }));
  }

  function restoreGroup(keys: Parameters<typeof restoreAppearanceKeys>[2]) {
    change(previous => restoreAppearanceKeys(previous, defaultAppearance, keys));
  }

  // "Immagini" exists only for custom frames, the others need a chosen frame.
  const sections = buildSections({
    t, tab, appearance, defaultAppearance, fonts, customFrame, customControls, patch, change, editTextStyle, updateZone,
    statsSample, setStatsSample, layers, goTo: setSection
  }).filter(item => item.id === 'images' || showSections);
  const active = sections.find(item => item.id === section) ?? sections[0];
  const searching = queryTerms.length > 0;
  const visibleSections = sections.filter(item => {
    if (!searching) return true;
    const haystack = normalizeSearch(`${item.title} ${item.keywords}`);
    return queryTerms.every(term => haystack.includes(term));
  });

  // The advanced group opens when one of its sections is chosen, and stays open while searching.
  useEffect(() => { if (active.group === 'advanced') setAdvancedOpen(true); }, [active.group]);

  // The stage preview shows a guide for the element being edited: a zone, a decoration or the shading limits.
  const guide = active.guide;
  const guideKey = !guide ? '' : guide.kind === 'zone' ? `zone:${guide.zone}` : guide.kind === 'decoration' ? `decoration:${guide.id}` : 'shading';
  const previewRef = useRef(onPreview);
  useEffect(() => { previewRef.current = onPreview; });
  // The guide object is new on every render, so the effect depends on guideKey instead.
  useEffect(() => {
    previewRef.current({ statsSample, guide });
  }, [statsSample, guideKey]);
  useEffect(() => () => previewRef.current({ statsSample: 'card' }), []);

  // Only a new request (nonce or zone) moves the editor to that element.
  useEffect(() => {
    if (!requestedZone) return;
    setQuery('');
    setSection(`element:${requestedZone.zone}`);
  }, [requestedZone?.nonce, requestedZone?.zone]);

  return <>
    <nav className="editor-focus-nav" aria-label={t('editorCustomizeFrame')}>
      <header className="editor-nav-head">
        <button type="button" className="editor-back" onClick={close}>
          <Icon name="collapse" size={16} />{t('editorBackToDeck')}
        </button>
        <h2>{t('editorCustomizeFrame')}</h2>
      </header>

      <div className="editor-nav-body">
        <TabList className="editor-template-tabs" label={t('editorFrameType')} items={frameTabs} value={tab} disabled={uploading} onChange={chooseTab} />
        <p className="editor-usage muted">
          {count ? t(count === 1 ? 'appliesToCardOne' : 'appliesToCards', { count }) : t('noFrameCards')}
        </p>

        {previewControls && <section className="editor-nav-group" aria-label={t('editorPreview')}>
          <h3>{t('editorPreview')}</h3>
          {previewControls}
        </section>}

        <div className="editor-search">
          <Icon name="search" size={16} />
          <input type="search" value={query} placeholder={t('searchOptions')} aria-label={t('searchOptions')}
            onChange={event => setQuery(event.target.value)} />
        </div>
        {!visibleSections.length && <p className="muted editor-help">{t('noOptionsFound')}</p>}
        {sectionGroups.map(group => {
          const items = visibleSections.filter(item => item.group === group.id);
          if (!items.length) return null;
          const collapsible = group.id === 'advanced';
          const open = !collapsible || advancedOpen || searching;
          const bodyId = `${listId}-${group.id}`;
          return <section className="editor-section-group" key={group.id}>
            {collapsible
              ? <button type="button" className="editor-group-title" aria-expanded={open} aria-controls={bodyId}
                onClick={() => setAdvancedOpen(value => !value)}>
                {t(group.title)}<Icon name={open ? 'up' : 'down'} size={14} />
              </button>
              : <h3 className="editor-group-title">{t(group.title)}</h3>}
            <div id={bodyId} hidden={!open}>
              <TabList className="editor-section-list" vertical label={t(group.title)}
                items={items.map(item => ({
                  id: item.id, label: item.title, count: item.count, changed: item.changed ? t('editorSectionChanged') : undefined,
                  ...(item.zone ? { visual: <ZoneMini rect={appearance.zones[item.zone]} /> } : { icon: item.icon })
                }))}
                value={active.id} idPrefix={listId} controls={panelId} onChange={setSection} />
            </div>
          </section>;
        })}
      </div>

      <footer className="editor-nav-foot">
        {showSections && <div className="editor-changes">
          <button type="button" className="editor-changes-toggle" aria-expanded={changesOpen} aria-controls={changesId}
            disabled={!changes.length} onClick={() => setChangesOpen(open => !open)}>
            <span>{changes.length
              ? t(changes.length === 1 ? 'changesBadgeOne' : 'changesBadge', { count: changes.length })
              : t('editorNoChanges')}</span>
            {!!changes.length && <Icon name={changesOpen ? 'up' : 'down'} size={14} />}
          </button>
          <ul id={changesId} className="editor-change-list" hidden={!changesOpen || !changes.length}>
            {changes.map(group => <li key={group.id}>
              <span>{t(changeLabels[group.id])}</span>
              <button type="button" className="editor-chip" onClick={() => restoreGroup(group.keys)}>{t('restoreChange')}</button>
            </li>)}
          </ul>
        </div>}
        <div className="editor-status">
          <span className={saveError ? 'error' : 'muted'} role="status">{saveError || (saving ? t('saving') : t('autosave'))}</span>
          {saveError && <button type="button" onClick={retry}>{t('retry')}</button>}
        </div>
        <button type="button" className="icon-label editor-reset" disabled={uploading || !changes.length || (tab === 'custom' && !customFrame)}
          onClick={() => setResetOpen(true)}>
          <Icon name="reset" size={16} />{t('resetAll')}
        </button>
      </footer>

      {resetOpen && <ConfirmDialog title={t('resetAllTitle')} confirmLabel={t('resetAll')} cancelLabel={t('confirmCancel')}
        onCancel={() => setResetOpen(false)} onConfirm={() => {
          setResetOpen(false);
          reset();
          layers.clear();
        }}>
        <ul className="editor-change-list">
          {changes.map(group => <li key={group.id}><span>{t(changeLabels[group.id])}</span></li>)}
        </ul>
      </ConfirmDialog>}
    </nav>

    <section id={panelId} className="editor-focus-controls" role="tabpanel" aria-label={active.title}>
      <header className="editor-controls-head">
        <h2>{active.title}</h2>
        <p>{active.help}</p>
        {active.changed && active.restore && <button type="button" className="editor-chip editor-restore-section"
          onClick={() => change(previous => active.restore!(previous, defaultAppearance))}>{t('editorRestoreSection')}</button>}
      </header>
      <div className="editor-controls-body">{active.body}</div>
      {removingLayer && <ConfirmDialog title={t('removeLayerTitle', { name: removingLayer.name })} confirmLabel={t('confirmRemove')}
        cancelLabel={t('confirmCancel')} onCancel={() => layers.setRemoving(undefined)} onConfirm={() => layers.removeLayer(removingLayer.id)} />}
    </section>
  </>;
}
