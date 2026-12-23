import { Home, type ProjectRow } from '../projects';

export enum HomeView {
  Grid = 'grid',
  Empty = 'empty',
  Locked = 'locked'
}

export const homeViewOf = ({ subscribed, count }: { subscribed: boolean; count: number }): HomeView => {
  if (count > 0) {
    return HomeView.Grid;
  }

  return subscribed ? HomeView.Empty : HomeView.Locked;
};

export const gridRowsOf = (rows: ProjectRow[], computerConnected: boolean): ProjectRow[] => {
  const cloud = rows.filter((row) => row.where === Home.Cloud);
  const computer = computerConnected ? rows.filter((row) => row.where === Home.Computer) : [];

  return [...cloud, ...computer];
};

const UNIT_LINE: Record<string, (amount: number) => string> = {
  m: (amount) => `${amount} min ago`,
  h: (amount) => `${amount} h ago`,
  d: (amount) => (amount === 1 ? 'yesterday' : `${amount} d ago`)
};

export const agoLine = (short: string, live: boolean): string => {
  if (live) {
    return 'working now';
  }

  const match = /^(\d+)([mhd])$/.exec(short);

  return match ? UNIT_LINE[match[2]](Number(match[1])) : 'just now';
};

export { tintOf, type Tint } from '../../../packages/project-tint/src';
