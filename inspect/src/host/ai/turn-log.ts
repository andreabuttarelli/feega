export const TURNS_KEPT = 500;

export enum TurnEnd {
  Done = 'done',
  Stopped = 'stopped',
  Failed = 'failed'
}

export enum TurnVerdict {
  Undone = 'undone',
  Retried = 'retried',
  Switched = 'switched'
}

export type TurnEntry = { chat: string; provider: string; model?: string; effort?: string; helper: boolean; context?: number; ms: number; end: TurnEnd; verdict?: TurnVerdict; undo?: string };

export type TurnStore = { load: () => TurnEntry[]; save: (turns: TurnEntry[]) => void };

const COUNTED: (TurnEnd | TurnVerdict)[] = [TurnEnd.Stopped, TurnEnd.Failed, TurnVerdict.Undone, TurnVerdict.Retried, TurnVerdict.Switched];

export function turnLog(store?: TurnStore) {
  const all = (): TurnEntry[] => store?.load() ?? [];

  const add = (entry: TurnEntry) => store?.save([...all(), entry].slice(-TURNS_KEPT));

  const judge = (match: (entry: TurnEntry) => boolean, verdict: TurnVerdict) => {
    const turns = all();
    const at = turns.findLastIndex(match);
    if (at >= 0) {
      store?.save(turns.with(at, { ...turns[at]!, verdict }));
    }
  };

  return { all, add, judge };
}

export function turnHistory(turns: TurnEntry[], provider: string): string[] {
  const groups = new Map<string, TurnEntry[]>();
  for (const each of turns.filter((turn) => turn.provider === provider)) {
    const ran = [each.model, each.effort].filter(Boolean).join(' ');
    groups.set(ran, [...(groups.get(ran) ?? []), each]);
  }

  return [...groups].map(([ran, mine]) => {
    const counts = COUNTED.map((mark) => ({ mark, count: mine.filter((each) => each.end === mark || each.verdict === mark).length }));
    const marks = counts.filter(({ count }) => count > 0).map(({ mark, count }) => `${count} ${mark}`);

    return `${ran || 'default'}: ${[`${mine.length} turns`, ...marks].join(', ')}`;
  });
}
