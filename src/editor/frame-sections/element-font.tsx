import type { FrameTextArea } from '../../shared/model.js';
import { FontPicker, fontStack } from '../Inspector.js';
import { VisualChoice } from '../VisualChoice.js';
import type { SectionContext } from './types.js';

/** The font of one element: the font of the frame, or a font of its own. */
export function ElementFont({ area, ctx }: { area: FrameTextArea; ctx: SectionContext }) {
  const { t, appearance, fonts, editTextStyle } = ctx;
  const frameFont = appearance.fontFamily ?? 'Georgia';
  const own = appearance.textStyles?.[area]?.fontFamily;
  const sample = (family: string) => <span className="editor-aa" style={{ fontFamily: fontStack(family) }} aria-hidden="true">Aa</span>;
  return <div className="editor-stack">
    <VisualChoice label={t('editorFont')} value={own ? 'own' : 'frame'}
      options={[
        { value: 'frame', label: t('editorFontFrame'), visual: sample(frameFont) },
        { value: 'own', label: t('editorFontOwn'), visual: sample(own ?? frameFont) }
      ]}
      onChange={mode => editTextStyle(area, { fontFamily: mode === 'own' ? own ?? frameFont : undefined })} />
    {own && <FontPicker value={own} fonts={fonts} onChange={fontFamily => editTextStyle(area, { fontFamily })} />}
  </div>;
}
