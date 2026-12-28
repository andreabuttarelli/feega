import { describe, expect, it } from 'vitest';
import { ShowAction, ShowKind, Outcome } from '../../agents/show-steps';
import { isBlankStill } from '../../agents/preview';
import { presentSteps } from './present';

const step = { action: ShowAction.Present, kind: ShowKind.Board, target: 'posters', frame: 'launch' };

const store = () => {
  const written: Record<string, string> = {};

  return { written, deps: { write: async (name: string, base64: string) => ((written[name] = base64), `/state/${name}`), now: () => 5 } };
};

describe('presentSteps', () => {
  it('writes the still in its own file and answers its path', async () => {
    const { written, deps } = store();
    const [result] = await presentSteps([step], { ...deps, shot: async () => ({ png: 'data:image/png;base64,AAAA', note: null }) });

    expect(result.outcome).toBe(Outcome.Done);
    expect(result.note).toContain('/state/frame--posters--launch--5.png');
    expect(written['frame--posters--launch--5.png']).toBe('AAAA');
  });

  it('leaves a blank picture the chat reads as could not draw', async () => {
    const { written, deps } = store();
    const [result] = await presentSteps([step], { ...deps, shot: async () => ({ png: null, note: 'The board has no items yet.' }) });

    expect(result.outcome).toBe(Outcome.NotPossible);
    expect(result.path).toBe('/state/frame--posters--launch--5.png');
    expect(result.note).toContain('The board has no items yet.');
    expect(isBlankStill(written['frame--posters--launch--5.png'])).toBe(true);
  });

  it('refuses a kind without a picture', async () => {
    const { deps } = store();
    const [result] = await presentSteps([{ action: ShowAction.Present, kind: ShowKind.Flow, target: 'x' }], { ...deps, shot: async () => ({ png: 'A', note: null }) });

    expect(result.outcome).toBe(Outcome.NotPossible);
  });
});
