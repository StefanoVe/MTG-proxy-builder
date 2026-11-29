import { assetURL, maxDecorations } from '../../shared/model.js';
import type { FrameDecoration } from '../../shared/model.js';
import { ZoneFields } from '../Inspector.js';
import { Icon } from '../Icon.js';
import { ImageDropzone } from '../ImageDropzone.js';
import { Select } from '../Select.js';
import { VisibilityConditionEditor } from '../VisibilityConditionEditor.js';
import { VisualChoice } from '../VisualChoice.js';
import type { VisualOption } from '../VisualChoice.js';
import { ColorControl, OpacityVisual, opacityLevels } from '../frame-controls.js';
import type { SectionBuilder } from './types.js';

export const decorationsSection: SectionBuilder = ({ t, appearance, patch, layers }) => {
  const { decorations, decoration, selectedLayer, renaming, setRenaming, uploading, uploadError, importDisabled, opaqueWarning } = layers;
  const opacityChoices: VisualOption<number>[] = opacityLevels.map(value => ({
    value, label: `${value}%`, visual: <OpacityVisual opacity={value / 100} />
  }));
  return {
    id: 'decorations', group: 'advanced', title: t('decorations'), icon: 'layers', help: t('editorHelpDecorations'),
    keywords: 'decorazioni immagini immagine svg png cornice angoli fregio sigillo livelli motivo opacità decoration image frame corners flourish seal layer opacity',
    count: decorations.length || undefined,
    guide: decoration ? { kind: 'decoration', id: decoration.id } : undefined,
    body: <div className="editor-stack">
      <ImageDropzone label={t('dropDecorationLabel')} disabled={decorations.length >= maxDecorations} busy={uploading}
        help={decorations.length >= maxDecorations ? t('layerLimit', { limit: maxDecorations }) : undefined}
        onFiles={files => { if (files[0]) void layers.upload(files[0]); }} />
      {uploading && <p role="status" className="muted">{t('importingDecoration')}</p>}
      {uploadError && <p role="alert" className="error">{uploadError}</p>}
      {appearance.overlay && <div className="template-overlay">
        <img src={assetURL(appearance.overlay)} alt="" /><span>{t('legacyOverlay')}</span>
        <button className="icon-button" aria-label={t('removePngOverlay')} onClick={() => patch({ overlay: undefined })}><Icon name="remove" /></button>
      </div>}
      {!!decorations.length && <ol className="template-layer-list" aria-label={t('layers')}>
        {decorations.map((item, index) => <li key={item.id}>
          {renaming?.id === item.id
            ? <input className="editor-rename" aria-label={t('layerNameInput')} autoFocus maxLength={255} value={renaming.value}
              onChange={event => setRenaming({ id: item.id, value: event.target.value })}
              onKeyDown={event => {
                if (event.key === 'Enter') { event.preventDefault(); layers.finishRename(true); }
                else if (event.key === 'Escape') { event.preventDefault(); layers.finishRename(false); }
              }}
              onBlur={() => layers.finishRename(true)} />
            : <button type="button" aria-pressed={item.id === selectedLayer} className="template-layer-name" onClick={() => layers.setSelectedLayer(item.id)}>
              <Icon name={item.source.kind === 'image' ? 'art' : 'layers'} size={16} /><span>{item.name}</span>
            </button>}
          <button type="button" className="icon-button" aria-label={t('renameLayerAria', { name: item.name })} onClick={() => layers.startRename(item)}><Icon name="edit" size={15} /></button>
          <button type="button" className="icon-button" aria-label={t('raiseLayer', { name: item.name })} disabled={index === decorations.length - 1} onClick={() => layers.shiftLayer(index, 1)}><Icon name="up" size={15} /></button>
          <button type="button" className="icon-button" aria-label={t('lowerLayer', { name: item.name })} disabled={index === 0} onClick={() => layers.shiftLayer(index, -1)}><Icon name="down" size={15} /></button>
          <button type="button" className="icon-button" aria-label={t('removeLayer', { name: item.name })} onClick={() => layers.setRemoving(item.id)}><Icon name="remove" size={15} /></button>
        </li>)}
      </ol>}
      {decoration && <fieldset className="template-settings editor-layer">
        <legend>{t('editLayer')}</legend>
        {opaqueWarning && <p role="status" className="editor-warning">{t('opaqueImageTint')}</p>}
        <div className="editor-pair">
          <label>{t('decorationColor')}<Select value={decoration.tint} onChange={event => layers.editDecoration({ tint: event.target.value as FrameDecoration['tint'] })}>
            <option value="original">{t('original')}</option><option value="card">{t('cardColor')}</option>
            <option value="text">{t('sameAsText')}</option><option value="custom">{t('custom')}</option>
          </Select></label>
          <label>{t('fit')}<Select value={decoration.fit} onChange={event => layers.editDecoration({ fit: event.target.value as FrameDecoration['fit'] })}>
            <option value="contain">{t('keepAspectRatio')}</option><option value="stretch">{t('fillArea')}</option>
          </Select></label>
        </div>
        {decoration.tint === 'custom' && <ColorControl label={t('decorationTint')} value={decoration.color} change={color => layers.editDecoration({ color })} />}
        <VisualChoice label={t('decorationOpacity')} value={Math.round(decoration.opacity * 100)} options={opacityChoices}
          custom={{ min: 0, max: 100, unit: '%' }} onChange={value => layers.editDecoration({ opacity: value / 100 })} />
        <VisibilityConditionEditor condition={decoration.hideWhen} change={hideWhen => layers.editDecoration({ hideWhen })} />
        <details className="editor-exact">
          <summary>{t('editorExactValues')}</summary>
          <ZoneFields rect={decoration.rect} update={rect => layers.editDecoration({ rect })} />
        </details>
        <p className="muted editor-help">{t('moveLayerHelp')}</p>
      </fieldset>}
    </div>
  };
};
