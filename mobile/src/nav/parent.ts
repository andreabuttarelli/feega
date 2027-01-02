export enum Back {
  Pop = 'pop',
  Replace = 'replace',
  Stay = 'stay'
}

type Facts = { inApp: boolean; signedIn: boolean };

type Parent = string | null | ((facts: Facts) => string | null);

const HOME = '/';
const INBOX = '/inbox';
const SETTINGS = '/settings';
const LOGIN = '/login';
const CONNECT = '/connect';

const PARENTS: Record<string, Parent> = {
  '': null,
  inbox: HOME,
  swipes: HOME,
  projects: HOME,
  apps: HOME,
  login: ({ inApp }) => (inApp ? HOME : null),
  email: LOGIN,
  'new-password': null,
  onboarding: null,
  auth: null,
  settings: HOME,
  thread: HOME,
  run: HOME,
  page: HOME,
  paywall: ({ inApp }) => (inApp ? SETTINGS : CONNECT),
  'delete-account': SETTINGS,
  connect: ({ inApp, signedIn }) => (inApp ? SETTINGS : signedIn ? null : LOGIN)
};

const partsOf = (path: string) => path.split('/').filter(Boolean);

export const parentOf = (path: string, facts: Facts): string | null => {
  const parts = partsOf(path);
  if (parts[0] === 'inbox' && parts.length > 1) {
    return INBOX;
  }

  const parent = PARENTS[parts[0] ?? ''] ?? null;

  return typeof parent === 'function' ? parent(facts) : parent;
};

export type Step = { kind: Back.Pop } | { kind: Back.Stay } | { kind: Back.Replace; to: string };

export const backTarget = (path: string, facts: Facts & { canGoBack: boolean }): Step => {
  const parent = parentOf(path, facts);

  if (parent === null) {
    return { kind: Back.Stay };
  }

  return facts.canGoBack ? { kind: Back.Pop } : { kind: Back.Replace, to: parent };
};
