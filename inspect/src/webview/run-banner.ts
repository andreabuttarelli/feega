import { RunStatus, type RunView } from '../host/agent-runs/run-view';
import type { Entered } from '../host/agent-runs/entry';

export enum BannerAction {
  Follow = 'follow',
  Back = 'back',
  Apply = 'apply'
}

export type BannerButton = { action: BannerAction; label: string };

export type Banner = { text: string; note: string | null; buttons: BannerButton[]; main: BannerAction | null; dismissible: boolean };

type Row = { text: string; actions: BannerAction[]; dismissible?: boolean };

const FINISHED = 'Finished in its own copy';
const DISMISSED_KEY = 'feega.runs.dismissed';
const KEPT_RUNS = 200;

const LOOSE: Record<RunStatus, Row | null> = {
  [RunStatus.Working]: null,
  [RunStatus.Review]: { text: FINISHED, actions: [BannerAction.Follow, BannerAction.Apply], dismissible: true },
  [RunStatus.Conflict]: { text: FINISHED, actions: [BannerAction.Follow, BannerAction.Apply], dismissible: true },
  [RunStatus.Failed]: { text: 'Stopped in its own copy', actions: [BannerAction.Follow] },
  [RunStatus.Applying]: { text: 'Bringing in the changes', actions: [] },
  [RunStatus.Interrupted]: { text: 'Interrupted by a restart', actions: [BannerAction.Follow] }
};

const INSIDE: Record<RunStatus, BannerAction[]> = {
  [RunStatus.Working]: [BannerAction.Back],
  [RunStatus.Review]: [BannerAction.Back, BannerAction.Apply],
  [RunStatus.Conflict]: [BannerAction.Back, BannerAction.Apply],
  [RunStatus.Failed]: [BannerAction.Back],
  [RunStatus.Applying]: [],
  [RunStatus.Interrupted]: [BannerAction.Back]
};

const labelOf = (action: BannerAction, run: RunView): string => {
  const labels: Record<BannerAction, string> = {
    [BannerAction.Follow]: 'See it',
    [BannerAction.Back]: 'Go back',
    [BannerAction.Apply]: run.into ? `Bring into ${run.into}` : 'Apply'
  };

  return labels[action];
};

const noteOf = (run: RunView): string | null => run.note ?? (run.conflicts.length ? `Conflicts in ${run.conflicts.join(', ')}.` : null);

export const bannerOf = (run: RunView | null, entered: Entered | null, dismissed: ReadonlySet<string> = new Set()): Banner | null => {
  if (!run) {
    return null;
  }

  const inside = entered?.run === run.id;
  const row: Row | null = inside ? { text: 'You are looking at its copy', actions: INSIDE[run.status] } : LOOSE[run.status];
  if (!row || (row.dismissible && dismissed.has(run.id))) {
    return null;
  }

  const { text, actions, dismissible = false } = row;

  return { text: run.project ? `${text} · ${run.project}` : text, note: noteOf(run), buttons: actions.map((action) => ({ action, label: labelOf(action, run) })), main: actions.at(-1) ?? null, dismissible };
};

export const loadDismissedRuns = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
};

export const saveDismissedRuns = (dismissed: ReadonlySet<string>): void => {
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify([...new Set([...loadDismissedRuns(), ...dismissed])].slice(-KEPT_RUNS)));
  } catch {
    return;
  }
};
