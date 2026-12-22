const CALLBACK = 'feega-mobile://auth/callback';

export function linkOf(params: Record<string, string | string[] | undefined>, opened: string | null): string | null {
  const pairs = Object.entries(params).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : []));
  if (pairs.length === 0) {
    return opened;
  }

  return `${CALLBACK}?${new URLSearchParams(pairs).toString()}`;
}
