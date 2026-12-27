import { describe, expect, it } from 'vitest';
import { Piece, SHELL, Zone, shellPlanOf } from './shell-plan';

describe('a described shell', () => {
  it('is the present look when nothing is asked', () => {
    expect(shellPlanOf({})).toEqual(SHELL);
  });

  it('drops unknown pieces and keeps the ones nobody may hide', () => {
    const plan = shellPlanOf({ zones: { [Zone.Pill]: ['play', 'rocket', 7, 'chat'] }, tabs: ['nowhere'] });

    expect(plan.zones[Zone.Pill]).toEqual([Piece.Play, Piece.Undo, Piece.More]);
    expect(plan.tabs).toEqual(SHELL.tabs);
  });
});
