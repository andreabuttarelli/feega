import { Scope, type FoundView } from '../agents/agent-import/found';

export type Group = { title: string; rows: FoundView[] };

const PREVIEW_LIMIT = 4;

const TITLE: Record<Scope, string> = { [Scope.Repo]: 'In this repo', [Scope.User]: 'On this machine' };

export const countTitle = (count: number): string => `Found ${count} ${count === 1 ? 'agent' : 'agents'}`;

export const previewOf = (found: FoundView[]): string[] => found.slice(0, PREVIEW_LIMIT).map((each) => each.name);

export const groupsOf = (found: FoundView[]): Group[] =>
  [Scope.Repo, Scope.User].map((scope) => ({ title: TITLE[scope], rows: found.filter((each) => each.scope === scope) })).filter((group) => group.rows.length > 0);

export function appsLine(found: FoundView[]): string {
  const labels = [...new Set(found.map((each) => each.appLabel))];
  if (labels.length < 2) {
    return labels.join('');
  }

  return `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;
}
