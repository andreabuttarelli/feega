import { describe, expect, it } from 'vitest';
import { TURNS_KEPT, TurnEnd, TurnVerdict, turnHistory, turnLog, type TurnEntry } from './turn-log';

const entry = (over: Partial<TurnEntry> = {}): TurnEntry => ({ chat: 'c', provider: 'claude', model: 'sonnet', effort: 'medium', helper: false, ms: 1, end: TurnEnd.Done, ...over });

describe('turn log', () => {
  it('keeps only the newest turns', () => {
    let kept: TurnEntry[] = [];
    const log = turnLog({ load: () => kept, save: (turns) => void (kept = turns) });

    for (let ms = 0; ms <= TURNS_KEPT; ms++) {
      log.add(entry({ ms }));
    }

    expect(kept).toHaveLength(TURNS_KEPT);
    expect(kept[0]!.ms).toBe(1);
  });

  it('sums up one provider by model and effort', () => {
    const turns = [entry(), entry({ end: TurnEnd.Failed, verdict: TurnVerdict.Retried }), entry({ provider: 'codex' })];

    expect(turnHistory(turns, 'claude')).toEqual(['sonnet medium: 2 turns, 1 failed, 1 retried']);
  });
});
