import { CardColorsEditor, customCardColorCount } from '../CardColorsEditor.js';
import { SymbolEditor, customSymbolCount } from '../SymbolEditor.js';
import type { SectionBuilder } from './types.js';

export const imagesSection: SectionBuilder = ({ t, tab, customFrame, customControls }) => tab !== 'custom' ? undefined : ({
  id: 'images', group: 'global', title: t('frameImagesTitle'), icon: 'art', help: t('editorHelpImages'),
  keywords: 'immagini cornice png set custom file frame images',
  body: <div className="editor-stack">
    {customControls}
    {!customFrame && <p className="editor-help">{t('chooseFrameFirst')}</p>}
  </div>
});

export const symbolsSection: SectionBuilder = ({ t, appearance, change }) => ({
  id: 'symbols', group: 'advanced', title: t('manaSymbols'), icon: 'mana', help: t('editorHelpSymbols'),
  keywords: 'simboli di mana simbolo icona colore symbols mana symbol icon',
  count: customSymbolCount(appearance) || undefined, body: <SymbolEditor appearance={appearance} change={change} />
});

export const cardColorsSection: SectionBuilder = ({ t, appearance, change }) => ({
  id: 'cardColors', group: 'advanced', title: t('cardColorsTitle'), icon: 'card', help: t('editorHelpCardColors'),
  keywords: 'colori delle carte carta identità bianco blu nero rosso verde incolore card colors white blue black red green colorless',
  count: customCardColorCount(appearance) || undefined, body: <CardColorsEditor appearance={appearance} change={change} />
});
