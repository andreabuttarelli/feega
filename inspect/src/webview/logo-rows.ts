import type { CloudAction, CloudState } from '../messages';
import type { GithubMenu } from '../host/github-account';
import type { Team } from '../host/teams';
import { cloudRowsOf } from './cloud-menu';
import { githubRowOf } from './github-view';
import { RowKind, type MenuGroup, type MenuRow } from './menu-rows';
import { teamMenuOf } from './team-view';

type LogoRows = {
  memory?: () => void;
  connectors: () => void;
  routines: () => void;
  github: GithubMenu | null;
  ongithub: () => void;
  teams: Team[];
  onteam: (id: string) => void;
  onmanage: () => void;
  cloud: CloudState | null;
  oncloud: (action: CloudAction) => void;
};

const action = (id: string, label: string, run: () => void): MenuRow => ({ kind: RowKind.Action, id, label, run });

export const logoRows = ({ memory, connectors, routines, github, ongithub, teams, onteam, onmanage, cloud, oncloud }: LogoRows): MenuGroup[] => {
  const githubRow = githubRowOf(github);
  const team = teamMenuOf(teams);
  const agents: MenuGroup = [...(memory ? [action('memory', 'agent memory', memory)] : []), action('connectors', 'connect apps', connectors), action('routines', 'routines', routines), ...(githubRow ? [action('github', githubRow.toLowerCase(), ongithub)] : [])];
  const members: MenuGroup = team
    ? [
        { kind: RowKind.Head, id: 'team', label: 'team' },
        ...(team.switchable ? teams : [team.current]).map((one): MenuRow => ({ kind: RowKind.Pick, id: `team-${one.id}`, label: one.name, on: one.id === team.current.id, run: () => onteam(one.id) })),
        action('manage-team', 'manage team', onmanage)
      ]
    : [];
  const saved: MenuGroup = cloud ? cloudRowsOf(cloud).map((row) => action(`cloud-${row.action}`, row.label.toLowerCase(), () => oncloud(row.action))) : [];

  return [agents, members, saved].filter((group) => group.length > 0);
};
