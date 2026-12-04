import { selectRecipe } from '../../shared/reconstruction/select.js';
import type { PackCatalog, Recipe, RecipeInput } from '../../shared/reconstruction/types.js';
import type { FaceText } from '../../shared/reconstruction/layouts.js';
import { parseFaceSections } from '../../shared/reconstruction/face-sections.js';
import type { Card, Zones } from '../../shared/model.js';
import { cardFrameColors } from '../card-colors.js';
import { getCatalog } from './catalog.js';

type Color = RecipeInput['colors'][number];
const colorKeys: Color[] = ['W', 'U', 'B', 'R', 'G'];
const twoFaceLayouts = ['split', 'aftermath', 'flip', 'adventure'];

/** Frame kinds drawn by the reconstruction engine. */
export const isReconstructed = (card: Card) =>
  card.frame.kind === 'printing' || card.frame.kind === 'modern' || card.frame.kind === 'classic' || card.frame.kind === 'engine-preset';

// Three colors select the gold frame; two would draw a split two-color frame.
const toneSelection = {
  white: { mana: '{W}', colors: ['W'] }, blue: { mana: '{U}', colors: ['U'] }, black: { mana: '{B}', colors: ['B'] },
  red: { mana: '{R}', colors: ['R'] }, green: { mana: '{G}', colors: ['G'] },
  multi: { mana: '{W}{U}{B}', colors: ['W', 'U', 'B'] }, artifact: { mana: '', colors: [] }, land: { mana: '', colors: [] }
} as const;

/** What the recipe is filled with; `family` follows the frame kind of modern and classic cards. */
export function recipeInput(card: Card): RecipeInput {
  const { printing } = card.source;
  const back = printing?.side === 1;
  const face = printing?.faces[back ? 1 : 0];
  let colors = (face?.colorIndicator ?? face?.colors ?? card.source.colors).filter(color => colorKeys.includes(color));
  if (!colors.length) colors = cardFrameColors(card).filter((color): color is Color => colorKeys.includes(color as Color));
  const { name, mana, type, rules, flavor, power, toughness, loyalty, defense, artist } = card.fields;
  return {
    faceMana: card.source.details?.faces.map(face => face.mana),
    printing, back, name, mana, type, rules, flavor, power, toughness, loyalty, defense, artist, colors,
    family: card.frame.kind === 'modern' || card.frame.kind === 'classic' ? card.frame.kind
      : card.frame.kind === 'engine-preset' ? card.frame.preset : undefined
  };
}

/**
 * Text of both halves for split, aftermath, flip and adventure cards. The card fields hold both halves as sections,
 * so edits are read back from them; the printing supplies what the sections cannot (flavor, second-half stats)
 * and replaces them when the text no longer parses.
 */
export function recipeFaces(card: Card): FaceText[] | undefined {
  const faces = card.source.details?.faces;
  if (!twoFaceLayouts.includes(card.source.printing?.layout ?? '') || !faces || faces.length < 2) return undefined;
  const pick = ({ name, mana, type, rules, flavor, power, toughness }: FaceText): FaceText => ({ name, mana, type, rules, flavor, power, toughness });
  const base = [pick(faces[0]), pick(faces[1])];
  const parsed = parseFaceSections(card.fields.rules, base);
  if (!parsed) return base;
  const { power, toughness, flavor } = card.fields;
  parsed[0] = { ...parsed[0], power, toughness, flavor: flavor || parsed[0].flavor };
  return parsed;
}

const recipes = new Map<string, Recipe>();

export function cardRecipe(card: Card): Recipe {
  const catalog = getCatalog();
  if (!catalog) throw new Error('Frame catalog not loaded');
  const input = recipeInput(card);
  const selection = { ...input };
  if (card.frame.kind === 'modern' || card.frame.kind === 'classic') {
    const tone = card.frame.tone === 'auto' ? undefined : toneSelection[card.frame.tone];
    if (tone) {
      selection.mana = tone.mana;
      selection.colors = [...tone.colors];
      const plain = input.type.replace(/\b(Artifact|Land|Vehicle)\b\s*/g, '').trim() || 'Enchantment';
      selection.type = card.frame.tone === 'land' ? 'Land' : card.frame.tone === 'artifact' ? `Artifact ${plain}` : plain;
      selection.rules = card.frame.tone === 'land' ? '' : input.rules;
    }
  }
  const key = JSON.stringify(selection);
  const cached = recipes.get(key);
  if (cached) return cached;
  if (recipes.size >= 300) recipes.delete(recipes.keys().next().value!);
  const recipe = selectRecipe(selection, catalog);
  recipes.set(key, recipe);
  return recipe;
}

const pct = (value: number) => +(value * 100).toFixed(2);
const percent = (box: { x: number; y: number; w: number; h: number }) => ({ x: pct(box.x), y: pct(box.y), w: pct(box.w), h: pct(box.h) });

/** Art, text and stats areas of a recipe as percentages, shaped like the zones of the other frames. */
export function recipeZones(recipe: Recipe, defaults: Zones): Zones {
  const { text } = recipe;
  const abilities = Object.entries(text).filter(([key]) => /^ability\d/.test(key)).map(([, box]) => box);
  const rules = text.rules ?? (abilities.length ? {
    x: Math.min(...abilities.map(box => box.x)), y: Math.min(...abilities.map(box => box.y)),
    w: Math.max(...abilities.map(box => box.x + box.w)) - Math.min(...abilities.map(box => box.x)),
    h: Math.max(...abilities.map(box => box.y + box.h)) - Math.min(...abilities.map(box => box.y))
  } : undefined);
  const stats = text.pt ?? text.loyalty ?? text.defense;
  return {
    art: percent(recipe.art),
    title: text.title ? percent(text.title) : defaults.title,
    type: text.type ? percent(text.type) : defaults.type,
    rules: rules ? percent(rules) : defaults.rules,
    stats: stats ? percent(stats) : defaults.stats,
    artist: defaults.artist
  };
}
