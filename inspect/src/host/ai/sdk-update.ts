import { atLeast, parseVersion } from './versions';

export const RECHECK_MS = 4 * 60 * 60 * 1000;
export const LOCK_MS = 10 * 60 * 1000;

export type SdkState = { current?: string; previous?: string };

const STABLE = /^\d+(\.\d+)*$/;

export const due = (lastCheck: number | undefined, now: number, enabled: boolean): boolean => enabled && (lastCheck === undefined || now - lastCheck >= RECHECK_MS);

export const locked = (lockedAt: number | null, now: number): boolean => lockedAt !== null && now - lockedAt < LOCK_MS;

export const bundledCli = (sdk: string, reference: string): string => [...reference.split('.').slice(0, -1), sdk.split('.').at(-1)].join('.');

const rank = (a: string, b: string): number => {
  const [x, y] = [parseVersion(a) ?? [], parseVersion(b) ?? []];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const gap = (x[i] ?? 0) - (y[i] ?? 0);
    if (gap !== 0) {
      return gap;
    }
  }

  return 0;
};

export const newest = (published: string[], minimum: string): string | null => {
  const major = parseVersion(minimum)?.[0];
  const fit = published.filter((version) => STABLE.test(version) && parseVersion(version)?.[0] === major && atLeast(version, minimum));

  return fit.sort(rank).at(-1) ?? null;
};

export const retained = ({ current, previous }: SdkState): string[] => [current, previous].filter((version): version is string => Boolean(version));
