import { Browser, Problem, type SignInView } from '../messages';

const PRIMARY = [Browser.Chrome, Browser.Safari];

export const BROWSER_LABEL: Record<Browser, string> = {
  [Browser.Chrome]: 'Chrome',
  [Browser.Safari]: 'Safari',
  [Browser.Brave]: 'Brave',
  [Browser.Edge]: 'Edge',
  [Browser.Arc]: 'Arc'
};

const PROBLEM_TEXT: Record<Problem, string> = {
  [Problem.NoCookies]: 'No cookie file found for that browser.',
  [Problem.KeychainRefused]: 'macOS did not share the browser key. Sync again and choose Allow.',
  [Problem.NoneForApp]: 'That browser has no sign-in for this app. Sign in to it there first, then sync again.',
  [Problem.FullDiskAccess]: 'macOS blocks reading that browser. Give VS Code Full Disk Access in System Settings, restart VS Code, then sync again.'
};

export const choicesOf = (sign: SignInView): Browser[] => PRIMARY.filter((browser) => sign.installed.includes(browser));

export const othersOf = (sign: SignInView): Browser[] => sign.installed.filter((browser) => !PRIMARY.includes(browser));

export const asksFirst = (sign: SignInView | null): boolean => sign !== null && !sign.asked && choicesOf(sign).length > 0;

export const syncLabel = (browser: Browser): string => `Sync sign-in from ${BROWSER_LABEL[browser]}`;

export const problemText = (problem: Problem): string => PROBLEM_TEXT[problem];

export const syncChanged = (before: SignInView | null, after: SignInView): boolean => (before?.synced ?? null) !== after.synced;

export const needsAccess = (sign: SignInView): boolean => sign.problem === Problem.FullDiskAccess;
