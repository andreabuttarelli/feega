export enum Screen {
  Drop = 'drop',
  Ready = 'ready',
  Left = 'left',
  Typing = 'typing',
  Team = 'team',
  Agent = 'agent',
  Starting = 'starting',
  Manage = 'manage',
  Replace = 'replace'
}

export type Base = { title: string; lead: string };

type State = { starting: boolean; view: Screen.Typing | Screen.Team | Screen.Agent | null; hasFile: boolean; missing: number; managing?: boolean };

export function screenOf({ starting, view, hasFile, missing, managing = false }: State): Screen {
  if (starting) {
    return Screen.Starting;
  }
  if (managing) {
    return hasFile ? Screen.Replace : Screen.Manage;
  }
  if (view) {
    return view;
  }
  if (!hasFile) {
    return Screen.Drop;
  }

  return missing > 0 ? Screen.Left : Screen.Ready;
}

const READY: Base = { title: 'found them', lead: 'Your site has everything it needs to start.' };

const FIXED: Partial<Record<Screen, Base>> = {
  [Screen.Ready]: READY,
  [Screen.Typing]: { title: 'type them in', lead: 'Paste each key here. They are saved encrypted and never shown again.' },
  [Screen.Team]: { title: 'ask a teammate', lead: 'Send them this link. It holds no keys and needs edit rights.' },
  [Screen.Agent]: { title: 'ask your agent', lead: 'Paste this in Claude Code, Codex or Cursor on your computer. It never reads the file.' },
  [Screen.Starting]: { title: 'starting your site', lead: 'A few seconds. This closes by itself.' },
  [Screen.Manage]: { title: "this site's keys", lead: 'What this site needs to connect to its services.' },
  [Screen.Replace]: READY
};

const leftTitle = (left: number): string => (left === 1 ? 'one key left' : `${left} keys left`);

export function headingOf(screen: Screen, left: number, base: Base): Base {
  if (screen === Screen.Left) {
    return left > 0 ? { title: leftTitle(left), lead: 'It was not in your file. The rest is ready.' } : READY;
  }

  return FIXED[screen] ?? base;
}

type Secrets = { left: number; added: number; needed: boolean };

const countOf = (count: number): string => `${count} secret ${count === 1 ? 'key' : 'keys'}`;

export function secretLine({ left, added, needed }: Secrets): { title: string; text: string } {
  const title = left > 0 ? `${countOf(left)} left out` : `${countOf(added)} added`;

  return { title, text: needed ? 'The secret key your site needs is listed above.' : 'Your site starts without them.' };
}
