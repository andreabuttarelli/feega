export enum Opening {
  Navigate = 'navigate',
  Reload = 'reload',
  Stay = 'stay'
}

type Ask = { at: string | null; to: string; bridged: boolean; failed: boolean };

export const pathOf = (url: string): string => {
  const parsed = new URL(url);

  return `${parsed.pathname}${parsed.search}`;
};

export function openingOf({ at, to, bridged, failed }: Ask): Opening {
  if (at === to) {
    return Opening.Stay;
  }
  if (at === null || !bridged || failed) {
    return Opening.Reload;
  }

  const from = new URL(at);
  const next = new URL(to);
  if (from.origin !== next.origin || from.pathname === next.pathname) {
    return Opening.Reload;
  }

  return Opening.Navigate;
}
