import Blocks from '@lucide/svelte/icons/blocks';
import Brain from '@lucide/svelte/icons/brain';
import Cloud from '@lucide/svelte/icons/cloud';
import GitBranch from '@lucide/svelte/icons/git-branch';
import Repeat from '@lucide/svelte/icons/repeat';
import UserRoundCog from '@lucide/svelte/icons/user-round-cog';
import Users from '@lucide/svelte/icons/users';
import type { CloudAction, CloudState } from '../messages';
import type { GithubMenu } from '../host/github-account';
import type { Team } from '../host/teams';
import { cloudRowsOf } from './cloud-menu';
import { githubRowOf } from './github-view';
import { RowKind, type MenuGroup, type MenuRow, type RowIcon } from './menu-rows';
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

const action = (id: string, label: string, icon: RowIcon, run: () => void): MenuRow => ({ kind: RowKind.Action, id, label, icon, run });
const page = (id: string, label: string, icon: RowIcon, run: () => void): MenuRow => ({ kind: RowKind.Action, id, label, icon, more: true, run });

export const logoRows = ({ memory, connectors, routines, github, ongithub, teams, onteam, onmanage, cloud, oncloud }: LogoRows): MenuGroup[] => {
  const githubRow = githubRowOf(github);
  const team = teamMenuOf(teams);
  const agents: MenuGroup = [...(memory ? [page('memory', 'goals and memory', Brain, memory)] : []), action('connectors', 'connect apps', Blocks, connectors), action('routines', 'routines', Repeat, routines), ...(githubRow ? [action('github', githubRow.toLowerCase(), GitBranch, ongithub)] : [])];
  const members: MenuGroup = team
    ? [
        { kind: RowKind.Head, id: 'team', label: 'team' },
        ...(team.switchable ? teams : [team.current]).map((one): MenuRow => ({ kind: RowKind.Pick, id: `team-${one.id}`, label: one.name, icon: Users, on: one.id === team.current.id, run: () => onteam(one.id) })),
        action('manage-team', 'manage team', UserRoundCog, onmanage)
      ]
    : [];
  const saved: MenuGroup = cloud ? cloudRowsOf(cloud).map((row) => action(`cloud-${row.action}`, row.label.toLowerCase(), Cloud, () => oncloud(row.action))) : [];

  return [agents, members, saved].filter((group) => group.length > 0);
};
