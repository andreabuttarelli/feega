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

export type Tint = { background: string; ink: string; accent: string; block: string };

const TINTS: Tint[] = [
  { background: '#fbf8f2', ink: '#1b1814', accent: '#1f5eff', block: '#ffffff' },
  { background: '#3a1c10', ink: '#ffe9cf', accent: '#ff8a3c', block: '#4c281a' },
  { background: '#e9ecef', ink: '#111111', accent: '#111111', block: '#ffffff' },
  { background: '#0f0f10', ink: '#ffffff', accent: '#ff5100', block: '#1d1d1f' }
];

export const tintOf = (name: string): Tint => {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) % TINTS.length;
  }

  return TINTS[hash];
};
