import { Browser, Problem, type SignInView } from '../messages';

export const MAX_INLINE = 3;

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
  [Problem.NoneForApp]: 'That browser has no sign-in for this app. Sign in to it there first, then sync again.',
  [Problem.FullDiskAccess]: 'macOS blocks reading that browser. Give VS Code Full Disk Access in System Settings, restart VS Code, then sync again.',
  [Problem.NoApp]: 'Start the app first, then sync again.',
  [Problem.Failed]: 'Reading the browser sign-in failed. Sync again.',
  [Problem.KeychainSlow]: 'macOS is asking for Keychain access. Check behind this window, then sync again.'
};

export const inlineOf = (sign: SignInView): Browser[] => sign.installed.slice(0, MAX_INLINE);

export const moreOf = (sign: SignInView): Browser[] => sign.installed.slice(MAX_INLINE);

export function dialogKind(sign: SignInView | null): DialogKind | null {
  if (sign === null || sign.synced !== null) {
    return null;
  }
  if (sign.chosen !== null && sign.problem !== null) {
    return DialogKind.Problem;
  }

  return !sign.asked && sign.installed.length > 0 ? DialogKind.First : null;
}

export function headingOf(sign: SignInView, kind: DialogKind): string {
  if (kind === DialogKind.Problem) {
    return sign.tried ? `Sign in to ${sign.tried.origin} in ${BROWSER_LABEL[sign.tried.browser]} first` : 'Your browser sign-in needs attention';
  }

  return sign.login ? 'This page asks you to sign in' : 'Use your browser sign-in?';
}

export const reloadWanted = (before: SignInView | null, after: SignInView): boolean => (before === null ? after.synced !== null : before.revision !== after.revision);

export const syncLabel = (browser: Browser): string => `Sync sign-in from ${BROWSER_LABEL[browser]}`;

export const problemText = (problem: Problem): string => PROBLEM_TEXT[problem];

export const needsAccess = (sign: SignInView): boolean => sign.problem === Problem.FullDiskAccess;
