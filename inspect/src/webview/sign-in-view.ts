import { Browser, Problem, type SignInView } from '../messages';

export const LOCK_TITLE = 'Sign in from a browser';

export const FORGET_LABEL = 'Stop using browser session';

export enum Product {
  Desktop = 'Feega',
  Editor = 'VS Code'
}

export enum DialogKind {
  First = 'first',
  Problem = 'problem'
}

export const BROWSER_LABEL: Record<Browser, string> = {
  [Browser.Chrome]: 'Chrome',
  [Browser.Safari]: 'Safari',
  [Browser.Firefox]: 'Firefox',
  [Browser.Brave]: 'Brave',
  [Browser.Edge]: 'Edge',
  [Browser.Arc]: 'Arc',
  [Browser.Opera]: 'Opera',
  [Browser.Vivaldi]: 'Vivaldi',
  [Browser.Chromium]: 'Chromium'
};

const PROBLEM_TEXT: Record<Problem, string> = {
  [Problem.NoCookies]: 'No cookie file found for that browser.',
  [Problem.KeychainRefused]: 'macOS did not share the browser key. Sync again and choose Always Allow.',
  [Problem.NoneForApp]: 'No sign-in for this app in that browser yet. Open the app there, sign in, then come back.',
  [Problem.FullDiskAccess]: 'macOS blocks reading that browser. Give {product} Full Disk Access in System Settings, restart {product}, then sync again.',
  [Problem.NoApp]: 'Start the app first, then sync again.',
  [Problem.Failed]: 'Reading the browser sign-in failed. Sync again.',
  [Problem.KeychainSlow]: 'macOS is asking for Keychain access. Check behind this window, then sync again.'
};

export const skipPersists = (openedFromMenu: boolean): boolean => !openedFromMenu;

export function dialogKind(sign: SignInView | null): DialogKind | null {
  if (sign === null || sign.synced !== null) {
    return null;
  }
  if (sign.chosen !== null && sign.problem !== null) {
    return DialogKind.Problem;
  }

  return sign.login && !sign.asked && sign.installed.length > 0 ? DialogKind.First : null;
}

export function headingOf(sign: SignInView, kind: DialogKind): string {
  if (kind === DialogKind.Problem) {
    return sign.tried ? `Sign in to ${sign.tried.origin} in ${BROWSER_LABEL[sign.tried.browser]} first` : 'Your browser sign-in needs attention';
  }

  return sign.login ? 'This page asks you to sign in' : 'Use your browser sign-in?';
}

export const reloadWanted = (before: SignInView | null, after: SignInView): boolean => (before === null ? after.synced !== null : before.revision !== after.revision);

export const syncLabel = (browser: Browser): string => `Sync sign-in from ${BROWSER_LABEL[browser]}`;

export const problemText = (problem: Problem, product: Product): string => PROBLEM_TEXT[problem].replaceAll('{product}', product);

export const retryOf = (sign: SignInView): { browser: Browser; origin: string | null } | null => {
  if (sign.tried) {
    return sign.tried;
  }

  return sign.synced !== null && sign.bounced.length > 0 ? { browser: sign.synced, origin: null } : null;
};

export const needsAccess = (sign: SignInView): boolean => sign.problem === Problem.FullDiskAccess;

export function statusOf(sign: SignInView): string {
  if (sign.busy !== null) {
    return 'reading';
  }
  if (sign.problem !== null) {
    return 'needs attention';
  }

  return sign.synced === null ? 'not signed in' : `from ${BROWSER_LABEL[sign.synced]}`;
}
