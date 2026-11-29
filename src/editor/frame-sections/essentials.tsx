import { defaultFrameTextSizes } from '../../shared/templates.js';
import { FontPicker } from '../Inspector.js';
import { VisualChoice } from '../VisualChoice.js';
import { dividerToggles, sizeChoices, strengthChoices } from '../frame-controls.js';
import { keyChanges } from './changes.js';
import type { SectionBuilder } from './types.js';

const suggestedFontNames = ['Georgia', 'Palatino', 'Palatino Linotype', 'Book Antiqua', 'Garamond', 'Baskerville', 'Cambria', 'Times New Roman'];

export const essentialsSection: SectionBuilder = ctx => {
  const { t, appearance, fonts, patch, editTextStyle, goTo } = ctx;
  const suggestedFonts = suggestedFontNames.filter(font => fonts.includes(font)).slice(0, 6);
  const shadeValue = Math.round((appearance.titleShade + appearance.rulesShade) / 2 * 100);
  const rulesSize = appearance.textStyles?.rules?.size ?? defaultFrameTextSizes.rules;
  return {
    ...keyChanges(ctx, ['fontFamily', 'titleShade', 'rulesShade', 'divider', 'titleDivider']),
    id: 'essentials', group: 'global', title: t('editorSectionEssentials'), icon: 'settings', help: t('editorHelpEssentials'),
    keywords: 'essenziali font carattere sfumatura ombra regole dimensione divisori linea testo essential font shading size dividers',
    body: <div className="editor-stack">
      <FontPicker value={appearance.fontFamily ?? 'Georgia'} fonts={fonts} onChange={fontFamily => patch({ fontFamily })} />
      {suggestedFonts.length > 0 && <div className="editor-chips" role="group" aria-label={t('suggestedFonts')}>
        {suggestedFonts.map(font => <button key={font} type="button" className="editor-chip" aria-pressed={(appearance.fontFamily ?? 'Georgia') === font}
          style={{ fontFamily: `"${font}", serif` }} onClick={() => patch({ fontFamily: font })}>{font}</button>)}
      </div>}
      <VisualChoice label={t('shadeStrength')} value={shadeValue} options={strengthChoices(t)} custom={{ min: 0, max: 100, unit: '%' }}
        onChange={value => patch({ titleShade: value / 100, rulesShade: value / 100 })} />
      <button type="button" className="editor-link" onClick={() => goTo('shading')}>{t('editorMoreIn', { name: t('editorSectionShading') })}</button>
      <VisualChoice label={t('rulesTextSize')} value={rulesSize} options={sizeChoices(t, defaultFrameTextSizes.rules)}
        custom={{ min: 8, max: 96, unit: 'px' }} help={t('rulesTextSizeHelp')} onChange={size => editTextStyle('rules', { size })} />
      <fieldset className="editor-group">
        <legend>{t('dividers')}</legend>
        {dividerToggles.map(([enabled, , label]) => <label className="check" key={enabled}>
          <input type="checkbox" checked={appearance[enabled] ?? false} onChange={event => patch({ [enabled]: event.target.checked })} />{t(label)}
        </label>)}
        <button type="button" className="editor-link" onClick={() => goTo('dividers')}>{t('editorMoreIn', { name: t('dividers') })}</button>
      </fieldset>
    </div>
  };
};
