import type { TemplateAppearance } from '../../shared/model.js';
import { appearanceDiffers, restoreAppearanceKeys } from '../appearance-diff.js';
import type { SectionContext } from './types.js';

/** The changed flag and the restore of a section whose settings are whole appearance keys. */
export function keyChanges({ appearance, defaultAppearance }: SectionContext, keys: readonly (keyof TemplateAppearance)[]) {
  return {
    changed: appearanceDiffers(appearance, defaultAppearance, keys),
    restore: (current: TemplateAppearance, base: TemplateAppearance) => restoreAppearanceKeys(current, base, keys)
  };
}
