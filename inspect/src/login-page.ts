export enum Match {
  Exact = 'exact',
  Prefix = 'prefix'
}

export const LOGIN_PATHS: ReadonlyArray<{ path: string; match: Match }> = [
  { path: '/login', match: Match.Exact },
  { path: '/signin', match: Match.Exact },
  { path: '/sign-in', match: Match.Exact },
  { path: '/log-in', match: Match.Exact },
  { path: '/auth', match: Match.Prefix },
  { path: '/logout', match: Match.Exact },
  { path: '/signout', match: Match.Exact },
  { path: '/sign-out', match: Match.Exact },
  { path: '/session/new', match: Match.Exact },
  { path: '/account/login', match: Match.Exact },
  { path: '/users/sign_in', match: Match.Exact }
];

const LOCALE_PREFIX = /^\/[a-z]{2}(-[a-z]{2})?(?=\/)/;
const TRAILING_SLASH = /\/+$/;
const REDIRECT_FROM = 300;
const REDIRECT_BELOW = 400;
const LOGIN_STATUSES = new Set([401, 403]);
const BASE = 'http://base.invalid';

const normal = (path: string) => path.toLowerCase().replace(TRAILING_SLASH, '').replace(LOCALE_PREFIX, '');

export function isLoginPath(path: string): boolean {
  const clean = normal(path);

  return LOGIN_PATHS.some((row) => clean === row.path || (row.match === Match.Prefix && clean.startsWith(`${row.path}/`)));
}

export const isLoginStatus = (status: number): boolean => LOGIN_STATUSES.has(status);

export type Landing = { path: string; status: number; location?: string };

export function landedOnLogin({ path, status, location }: Landing): boolean {
  const redirected = status >= REDIRECT_FROM && status < REDIRECT_BELOW && location !== undefined && URL.canParse(location, BASE) && isLoginPath(new URL(location, BASE).pathname);

  return redirected || isLoginPath(path) || isLoginStatus(status);
}
