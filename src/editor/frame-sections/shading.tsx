import { ColorControl, ShadingGroup, shadingGroups } from '../frame-controls.js';
import { keyChanges } from './changes.js';
import type { SectionBuilder } from './types.js';

export const shadingSection: SectionBuilder = ctx => {
  const { t, appearance, patch } = ctx;
  return {
  ...keyChanges(ctx, ['shadeColor', 'titleShade', 'rulesShade', 'titleBlur', 'rulesBlur', 'topEffect', 'bottomEffect']),
  id: 'shading', group: 'global', title: t('editorSectionShading'), icon: 'overlay', help: t('editorHelpShading'),
  keywords: 'sfumature sfumatura ombra intensità altezza sfocatura fino nome tipo testo libera colore shading shade height blur reach free',
  guide: { kind: 'shading' },
  body: <div className="editor-stack">
    <ColorControl label={t('shadeColor')} value={appearance.shadeColor ?? '#141820'} change={shadeColor => patch({ shadeColor })} />
    {shadingGroups.map(config => <ShadingGroup key={config.effect} config={config} appearance={appearance} patch={patch} />)}
  </div>
  };
};
