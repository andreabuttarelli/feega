import { TEAM_PATH } from '$lib/settings/paths';

export enum TeamMenuKind {
  Team = 'team',
  Separator = 'separator',
  New = 'new',
  Settings = 'settings'
}

export type TeamMenuEntry =
  | { kind: TeamMenuKind.Team; id: string; name: string; current: boolean }
  | { kind: TeamMenuKind.Separator }
  | { kind: TeamMenuKind.New }
  | { kind: TeamMenuKind.Settings; href: string };

export function teamMenu(workspaces: { id: string; name: string }[], currentId: string): TeamMenuEntry[] {
  return [
    ...workspaces.map((w) => ({ kind: TeamMenuKind.Team as const, id: w.id, name: w.name, current: w.id === currentId })),
    { kind: TeamMenuKind.Separator },
    { kind: TeamMenuKind.New },
    { kind: TeamMenuKind.Settings, href: TEAM_PATH }
  ];
}
