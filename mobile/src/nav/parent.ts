export enum Back {
  Pop = 'pop',
  Replace = 'replace',
  Stay = 'stay'
}

type Facts = { inApp: boolean };

type Parent = string | null | ((facts: Facts) => string | null);

const HOME = '/';
const SETTINGS = '/settings';

const PARENTS: Record<string, Parent> = {
  '': null,
  swipes: null,
  projects: null,
  login: null,
  onboarding: null,
  auth: null,
  settings: HOME,
  thread: HOME,
  run: HOME,
  page: HOME,
  paywall: SETTINGS,
  'delete-account': SETTINGS,
  connect: ({ inApp }) => (inApp ? SETTINGS : null)
};

const segmentOf = (path: string) => path.split('/').filter(Boolean)[0] ?? '';

export const parentOf = (path: string, facts: Facts): string | null => {
  const parent = PARENTS[segmentOf(path)] ?? null;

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
