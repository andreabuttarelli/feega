import { ClosedReason, PreviewState, type ChatRow, type TreeActivity, type TreePreview, type TreeRow, type TreesView } from '../messages';

export enum Step {
  Back = -1,
  Forward = 1
}

export const STEP_CODE: Record<string, Step> = { BracketLeft: Step.Back, BracketRight: Step.Forward };

export const STRIP_MS = 20_000;

export function stepOf(event: Pick<KeyboardEvent, 'altKey' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'code'>): Step | null {
  if (!event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) {
    return null;
  }

  return STEP_CODE[event.code] ?? null;
}

export const switchable = (view: TreesView | null): TreeRow[] => (view?.trees ?? []).filter((tree) => tree.path !== null);

export const otherBranches = (view: TreesView | null): string[] => [
  ...(view?.trees ?? []).filter((tree) => tree.path === null).map((tree) => tree.branch),
  ...(view?.closed ?? []).filter((row) => row.reason === ClosedReason.Merged).map((row) => row.name)
];

export function neighbour(rows: TreeRow[], step: Step): TreeRow | null {
  if (rows.length < 2) {
    return null;
  }

  const at = Math.max(0, rows.findIndex((row) => row.current));

  return rows[(at + step + rows.length) % rows.length];
}

export const isLive = (row: TreeRow, chats: Pick<ChatRow, 'cwd' | 'running'>[]): boolean => row.running || chats.some((chat) => chat.running && chat.cwd === row.path);

export const thumbOf = (previews: TreePreview[], path: string | null): string | null => previews.find((preview) => preview.path === path && preview.state === PreviewState.Ready)?.url ?? null;

export const stripOf = (activity: Record<string, TreeActivity>, path: string | null, now: number): TreeActivity | null => {
  const found = path ? activity[path] : undefined;

  return found && now - found.at < STRIP_MS ? found : null;
};

export type Follow = { path: string; route: string; at: number };

export function followed(activity: TreeActivity | null, on: boolean, seen: number): Follow | null {
  if (!on || !activity || !activity.route || activity.at <= seen) {
    return null;
  }

  return { path: activity.path, route: activity.route, at: activity.at };
}
