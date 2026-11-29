import { decorationsSection } from './decorations.js';
import { dividersSection } from './dividers.js';
import { essentialsSection } from './essentials.js';
import { elementSections } from './elements.js';
import { shadingSection } from './shading.js';
import { cardColorsSection, imagesSection, symbolsSection } from './simple.js';
import { textSection } from './text.js';
import type { Section, SectionBuilder, SectionContext } from './types.js';

/** Every section of the frame editor, in the order they are listed. A new section is one builder added here. */
const builders: SectionBuilder[] = [
  imagesSection, essentialsSection, textSection, shadingSection, dividersSection,
  ...elementSections,
  decorationsSection, symbolsSection, cardColorsSection
];

export function buildSections(ctx: SectionContext): Section[] {
  return builders.flatMap(build => build(ctx) ?? []);
}
