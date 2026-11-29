import type { Card, FrameVisibilityCondition } from './model.js';

// A query can list alternatives separated by "|": the condition matches when the field contains any of them.
export function hiddenByCondition(condition: FrameVisibilityCondition | undefined,
  fields: Pick<Card['fields'], FrameVisibilityCondition['field']>): boolean {
  const alternatives = (condition?.query ?? '').split('|')
    .map(part => part.trim().normalize().toLowerCase()).filter(Boolean);
  if (!condition || alternatives.length === 0) return false;
  const value = fields[condition.field].normalize().toLowerCase();
  const matches = alternatives.some(alternative => value.includes(alternative));
  return condition.negate ? !matches : matches;
}
