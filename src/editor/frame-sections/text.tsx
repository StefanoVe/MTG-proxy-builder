import { FontPicker } from '../Inspector.js';
import { ColorControl } from '../frame-controls.js';
import { keyChanges } from './changes.js';
import type { SectionBuilder } from './types.js';

export const textSection: SectionBuilder = ctx => {
  const { t, appearance, fonts, patch } = ctx;
  return {
  ...keyChanges(ctx, ['fontFamily', 'textColor']),
  id: 'text', group: 'global', title: t('editorSectionText'), icon: 'text', help: t('editorHelpFont'),
  keywords: 'font carattere colore testo base famiglia tipografia font color text typeface',
  body: <div className="editor-stack">
    <FontPicker value={appearance.fontFamily ?? 'Georgia'} fonts={fonts} onChange={fontFamily => patch({ fontFamily })} />
    <div className="editor-stack">
      <ColorControl label={t('textColor')} value={appearance.textColor} change={textColor => patch({ textColor })} />
      <p className="muted editor-help">{t('textColorHelp')}</p>
    </div>
  </div>
  };
};
