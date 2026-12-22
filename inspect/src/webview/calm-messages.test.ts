import { describe, expect, it } from 'vitest';
import { AgentAsk, ToView } from '../messages';
import { waitsForTheHand } from './calm-messages';

const ask = (flow?: string) => ({ kind: ToView.AgentAsk, id: 1, ask: AgentAsk.Screenshot, selection: false, ...(flow && { flow }) }) as const;

describe('what waits while the canvas moves', () => {
  it('keeps the request to photograph a new flow behind the flow itself', () => {
    expect(waitsForTheHand({ kind: ToView.Flows })).toBe(true);
    expect(waitsForTheHand(ask('sign-up'))).toBe(true);
  });

  it('answers every other question of an agent at once', () => {
    expect(waitsForTheHand(ask())).toBe(false);
  });
});
