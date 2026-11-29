import { ElementColors } from '../ElementColorsEditor.js';
import { VisibilityConditionEditor } from '../VisibilityConditionEditor.js';
import { VisualChoice } from '../VisualChoice.js';
import type { VisualOption } from '../VisualChoice.js';
import {
  DistanceVisual, LengthVisual, ThicknessVisual, alignChoices, dividerToggles, distanceLevels, lengthLevels, strokeSample, thicknessLevels
} from '../frame-controls.js';
import { keyChanges } from './changes.js';
import type { SectionBuilder } from './types.js';

export const dividersSection: SectionBuilder = ctx => {
  const { t, appearance, patch, change } = ctx;
  const dividerLength = appearance.dividerLength ?? 100;
  const dividerPadding = appearance.dividerPadding ?? 6;
  const lengthChoices: VisualOption<number>[] = lengthLevels.map(([value, key]) => ({ value, label: t(key), visual: <LengthVisual length={value} /> }));
  const thicknessChoices: VisualOption<number>[] = thicknessLevels.map(value => ({
    value, label: `${value} px`, visual: <ThicknessVisual thickness={value} />
  }));
  const distanceChoices: VisualOption<number>[] = distanceLevels.map(([value, key]) => ({ value, label: t(key), visual: <DistanceVisual distance={value} /> }));
  const strokeChoices: VisualOption<NonNullable<typeof appearance.dividerStyle>>[] = [
    { value: 'solid', label: t('solid'), visual: strokeSample('solid') },
    { value: 'fade', label: t('fadedEnds'), visual: strokeSample('fade') },
    { value: 'dashed', label: t('dashed'), visual: strokeSample('dashed') }
  ];
  return {
    ...keyChanges(ctx, ['divider', 'titleDivider', 'dividerLength', 'dividerWeight', 'dividerPadding', 'dividerAlign', 'dividerStyle', 'titleDividerHideWhen', 'dividerHideWhen', 'accent']),
    id: 'dividers', group: 'global', title: t('dividers'), icon: 'batch', help: t('editorHelpDividers'),
    keywords: 'divisori divisore colore linee linea lunghezza spessore distanza allineamento tratto divider line length thickness distance alignment stroke',
    body: <div className="editor-stack">
      {dividerToggles.map(([enabled, condition, label]) => {
        const on = appearance[enabled] ?? false;
        return <div className="template-divider-controls" role="group" aria-label={t(label)} key={enabled}>
          <label className="check"><input type="checkbox" checked={on}
            onChange={event => patch({ [enabled]: event.target.checked })} />{t(label)}</label>
          <VisibilityConditionEditor condition={appearance[condition]} disabled={!on} change={value => patch({ [condition]: value })} />
        </div>;
      })}
      <VisualChoice label={t('dividerLength')} value={dividerLength} options={lengthChoices} custom={{ min: 5, max: 100, unit: '%' }}
        onChange={value => patch({ dividerLength: value })} />
      <VisualChoice label={t('dividerWeight')} value={appearance.dividerWeight ?? 2} options={thicknessChoices}
        custom={{ min: 1, max: 12, unit: 'px' }} onChange={value => patch({ dividerWeight: value })} />
      <VisualChoice label={t('dividerPadding')} value={dividerPadding} options={distanceChoices} custom={{ min: 0, max: 100, unit: 'px' }}
        onChange={value => patch({ dividerPadding: value })} />
      <VisualChoice label={t('alignment')} value={appearance.dividerAlign ?? 'center'} options={alignChoices(t)}
        disabled={dividerLength >= 100} help={dividerLength >= 100 ? t('alignmentNoEffectHelp') : undefined}
        onChange={value => patch({ dividerAlign: value })} />
      <VisualChoice label={t('stroke')} value={appearance.dividerStyle ?? 'solid'} options={strokeChoices}
        onChange={value => patch({ dividerStyle: value })} />
      <ElementColors ids={['dividers']} appearance={appearance} change={change} />
    </div>
  };
};
