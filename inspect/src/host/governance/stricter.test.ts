import { describe, expect, it } from 'vitest';
import { ActionClass } from './action-class';
import { Mode } from './policy-table';
import { CAUTION, PRESETS, Policy, rulesOf } from '../ai/permission-policy';
import { stricter } from './stricter';

const rulesWithReview = (review: boolean) => ({ ...rulesOf(Policy.Auto), review });

describe('the stricter of two rules', () => {
  it('takes the tighter mode for every action class, whichever side it is on', () => {
    const edits = rulesOf(Policy.Edits);
    const auto = rulesOf(Policy.Auto);

    expect(stricter(auto, edits).table).toEqual(PRESETS[Policy.Edits]);
    expect(stricter(edits, auto).table).toEqual(PRESETS[Policy.Edits]);
  });

  it('keeps every caution, block and confinement of either side', () => {
    const auto = { ...rulesOf(Policy.Auto), blocks: { commands: ['rm'], paths: [] } };
    const ask = { ...rulesOf(Policy.Ask), blocks: { commands: ['dd'], paths: ['/x'] }, confined: true };

    const both = stricter(auto, ask);

    expect(both.caution).toEqual(CAUTION[Policy.Ask]);
    expect(both.blocks).toEqual({ commands: ['rm', 'dd'], paths: ['/x'] });
    expect(both.confined).toBe(true);
  });

  it('lets a block win over an ask', () => {
    const blocking = { table: { ...PRESETS[Policy.Ask], [ActionClass.Send]: Mode.Block } };

    expect(stricter(rulesOf(Policy.Ask), blocking).table[ActionClass.Send]).toBe(Mode.Block);
  });

  it('keeps the review when only one side asks for it', () => {
    expect(stricter(rulesWithReview(true), rulesWithReview(false)).review).toBe(true);
    expect(stricter(rulesWithReview(false), rulesWithReview(true)).review).toBe(true);
    expect(stricter(rulesWithReview(false), rulesWithReview(false)).review).toBe(false);
  });
});
