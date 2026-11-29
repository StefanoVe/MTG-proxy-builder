import type { ReactNode } from 'react';
import type { MessageKey } from '../../shared/i18n.js';
import type { Template, TemplateAppearance, FrameTextArea, FrameTextStyle, Zones } from '../../shared/model.js';
import type { CustomFrame } from '../../shared/templates.js';
import type { IconName } from '../Icon.js';
import type { useI18n } from '../i18n.js';
import type { StatsSample } from '../StatsEditor.js';
import type { DecorationLayers } from './useDecorationLayers.js';

export type SectionGroup = 'global' | 'elements' | 'advanced';
/** What the stage preview draws for the section being edited. */
export type FrameGuide = { kind: 'zone'; zone: keyof Zones } | { kind: 'decoration'; id: string } | { kind: 'shading' };
export type AppearanceUpdate = (appearance: TemplateAppearance) => TemplateAppearance;

export type Section = {
  id: string; group: SectionGroup; title: string; icon: IconName; help: string; keywords: string;
  count?: number; guide?: FrameGuide;
  /** The card element the section edits; the sidebar shows a miniature of its position. */
  zone?: keyof Zones;
  /** True when the section holds settings that differ from the original. */
  changed?: boolean;
  /** Sets the settings of the section back to the original. */
  restore?: (current: TemplateAppearance, base: TemplateAppearance) => TemplateAppearance;
  body: ReactNode;
};

/** Everything a section needs to draw its controls and edit the frame. */
export type SectionContext = {
  t: ReturnType<typeof useI18n>['t'];
  tab: Template | 'custom';
  appearance: TemplateAppearance;
  /** The appearance the frame is compared against. */
  defaultAppearance: TemplateAppearance;
  fonts: string[];
  customFrame?: CustomFrame;
  customControls?: ReactNode;
  patch: (values: Partial<TemplateAppearance>) => void;
  change: (update: AppearanceUpdate) => void;
  editTextStyle: (area: FrameTextArea, style: FrameTextStyle) => void;
  updateZone: (zone: keyof Zones, rect: Zones[keyof Zones]) => void;
  statsSample: StatsSample;
  setStatsSample: (sample: StatsSample) => void;
  layers: DecorationLayers;
  goTo: (id: string) => void;
};

/** A section builder returns nothing when the section does not apply to the current frame. */
export type SectionBuilder = (ctx: SectionContext) => Section | undefined;
