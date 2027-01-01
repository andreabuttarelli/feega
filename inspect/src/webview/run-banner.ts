import { RunStatus, type RunView } from '../host/agent-runs/run-view';
import type { Entered } from '../host/agent-runs/entry';

export enum BannerAction {
  Follow = 'follow',
  Back = 'back',
  Apply = 'apply'
}

export type BannerButton = { action: BannerAction; label: string };

export type Banner = { text: string; note: string | null; buttons: BannerButton[]; main: BannerAction | null };

type Row = { text: string; actions: BannerAction[] };

const FINISHED = 'Finished in its own copy';

const LOOSE: Record<RunStatus, Row> = {
  [RunStatus.Working]: { text: 'Working in its own copy', actions: [BannerAction.Follow] },
  [RunStatus.Review]: { text: FINISHED, actions: [BannerAction.Follow, BannerAction.Apply] },
  [RunStatus.Conflict]: { text: FINISHED, actions: [BannerAction.Follow, BannerAction.Apply] },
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
    [BannerAction.Follow]: run.status === RunStatus.Working ? 'Follow' : 'See it',
    [BannerAction.Back]: 'Go back',
    [BannerAction.Apply]: run.into ? `Bring into ${run.into}` : 'Apply'
  };

  return labels[action];
};

const noteOf = (run: RunView): string | null => run.note ?? (run.conflicts.length ? `Conflicts in ${run.conflicts.join(', ')}.` : null);

export const bannerOf = (run: RunView | null, entered: Entered | null): Banner | null => {
  if (!run) {
    return null;
  }

  const inside = entered?.run === run.id;
  const { text, actions } = inside ? { text: 'You are looking at its copy', actions: INSIDE[run.status] } : LOOSE[run.status];

  return { text: run.project ? `${text} · ${run.project}` : text, note: noteOf(run), buttons: actions.map((action) => ({ action, label: labelOf(action, run) })), main: actions.at(-1) ?? null };
};
