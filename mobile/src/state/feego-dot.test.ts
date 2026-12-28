import { describe, expect, it } from 'vitest';
import { Policy } from './policy';
import { Dot, dotOf } from './feego-dot';
import { UpgradePhase } from '../transport/types';

const calm = { percent: 10, policy: Policy.Ask, upgrade: UpgradePhase.None };

describe('dotOf', () => {
  it('stays quiet when nothing needs a look', () => {
    expect(dotOf(calm)).toBe(Dot.None);
  });

  it('shows when the context is getting full', () => {
    expect(dotOf({ ...calm, percent: 95 })).toBe(Dot.Shown);
  });

  it('shows when the agent may act without asking', () => {
    expect(dotOf({ ...calm, policy: Policy.Auto })).toBe(Dot.Shown);
    expect(dotOf({ ...calm, policy: Policy.Edits })).toBe(Dot.Shown);
  });

  it('shows when a better agent is offered', () => {
    expect(dotOf({ ...calm, upgrade: UpgradePhase.Offered })).toBe(Dot.Shown);
  });
});
