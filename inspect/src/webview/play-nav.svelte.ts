export enum PlayMove {
  Back = 'back',
  Forward = 'forward',
  Reload = 'reload',
  Go = 'go'
}

type PlayCommand = { move: PlayMove; path: string; n: number };

export const playNav = $state<{ active: boolean; route: string; canBack: boolean; canForward: boolean; command: PlayCommand | null }>({ active: false, route: '/', canBack: false, canForward: false, command: null });

export const sendPlay = (move: PlayMove, path = '') => {
  playNav.command = { move, path, n: (playNav.command?.n ?? 0) + 1 };
};

export function pathOf(url: string): string {
  const parsed = new URL(url);

  return parsed.pathname;
}

export function withPath(url: string, path: string): string {
  const parsed = new URL(url);
  const [pathname, search = ''] = path.split('?');
  parsed.pathname = pathname;
  new URLSearchParams(search).forEach((value, key) => parsed.searchParams.set(key, value));

  return parsed.toString();
}
