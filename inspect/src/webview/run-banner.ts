import { RunStatus, type RunView } from '../host/agent-runs/run-view';
import type { Entered } from '../host/agent-runs/entry';

export enum BannerAction {
  Follow = 'follow',
  Back = 'back',
  Apply = 'apply'
}

export type Banner = { text: string; actions: BannerAction[] };

type Row = { text: (run: RunView) => string; actions: BannerAction[] };

const finished = (run: RunView) => `${run.agent} finished in its own copy`;

const LOOSE: Record<RunStatus, Row> = {
  [RunStatus.Working]: { text: () => 'Working in its own copy · Follow live', actions: [BannerAction.Follow] },
  [RunStatus.Review]: { text: finished, actions: [BannerAction.Follow, BannerAction.Apply] },
  [RunStatus.Conflict]: { text: finished, actions: [BannerAction.Follow, BannerAction.Apply] },
  [RunStatus.Failed]: { text: (run) => `${run.agent} stopped in its own copy`, actions: [BannerAction.Follow] },
  [RunStatus.Applying]: { text: () => 'Applying the changes', actions: [] },
  [RunStatus.Interrupted]: { text: (run) => `${run.agent} was interrupted when the host restarted`, actions: [BannerAction.Follow] }
};

const INSIDE: Record<RunStatus, BannerAction[]> = {
  [RunStatus.Working]: [BannerAction.Back],
  [RunStatus.Review]: [BannerAction.Back, BannerAction.Apply],
  [RunStatus.Conflict]: [BannerAction.Back, BannerAction.Apply],
  [RunStatus.Failed]: [BannerAction.Back],
  [RunStatus.Applying]: [],
  [RunStatus.Interrupted]: [BannerAction.Back]
};

export const bannerOf = (run: RunView | null, entered: Entered | null): Banner | null => {
  if (!run) {
    return null;
  }

  if (entered?.run === run.id) {
    return { text: `Following ${run.agent}`, actions: INSIDE[run.status] };
  }

  const row = LOOSE[run.status];

  return { text: row.text(run), actions: row.actions };
};
