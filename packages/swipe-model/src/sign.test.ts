import { describe, expect, it } from 'vitest';
import { CardKind } from './kind-rules';
import { Sign, signOf } from './sign';

describe('signOf', () => {
  it('says undoable for a page change', () => {
    expect(signOf(CardKind.PageChange)).toBe(Sign.Undoable);
  });

  it('says it leaves the computer for a message sent outside', () => {
    expect(signOf(CardKind.Outside)).toBe(Sign.Leaves);
  });

  it('says nothing is applied yet for a problem handed to the agent', () => {
    expect(signOf(CardKind.Problem)).toBe(Sign.Held);
  });

  it('has a sign for every kind', () => {
    Object.values(CardKind).forEach((kind) => expect(Object.values(Sign)).toContain(signOf(kind)));
  });
});
