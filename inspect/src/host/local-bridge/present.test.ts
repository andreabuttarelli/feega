import { describe, expect, it } from 'vitest';
import { ShowAction, ShowKind, Outcome } from '../../agents/show-steps';
import { presentSteps } from './present';

const step = { action: ShowAction.Present, kind: ShowKind.Board, target: 'posters', frame: 'launch' };

describe('presentSteps', () => {
  it('writes the still and answers its path', async () => {
    const written: Record<string, string> = {};
    const [result] = await presentSteps([step], {
      shot: async () => ({ png: 'data:image/png;base64,AAAA', note: null }),
      write: async (path, base64) => void (written[path] = base64)
    });

    expect(result.outcome).toBe(Outcome.Done);
    expect(result.note).toContain('.feega/previews/frame--posters--launch.png');
    expect(written['.feega/previews/frame--posters--launch.png']).toBe('AAAA');
  });

  it('says why when nothing could be drawn', async () => {
    const [result] = await presentSteps([step], { shot: async () => ({ png: null, note: 'The board has no items yet.' }), write: async () => undefined });

    expect(result.outcome).toBe(Outcome.NotPossible);
    expect(result.note).toBe('The board has no items yet.');
  });

  it('refuses a kind without a picture', async () => {
    const [result] = await presentSteps([{ action: ShowAction.Present, kind: ShowKind.Flow, target: 'x' }], { shot: async () => ({ png: 'A', note: null }), write: async () => undefined });

    expect(result.outcome).toBe(Outcome.NotPossible);
  });
});
