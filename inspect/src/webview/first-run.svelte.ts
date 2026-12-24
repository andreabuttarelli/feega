import type { CheckReport } from './site-issues';
export enum Want {
  NewApp = 'make a new app',
  ThisProject = 'work on this project'
}

export enum Decide {
  Swipe = 'show me choices, I swipe',
  Talk = "let's talk"
}

export enum Step {
  Ask = 'ask',
  AppWhat = 'app what',
  AppHow = 'app how',
  Findings = 'findings'
}

export enum Opens {
  Deck = 'deck',
  Canvas = 'canvas'
}

export type FirstRunContext = {
  project: string;
  findings: string[];
  newProjectOn: boolean;
  ask: (text: string) => void;
  choose: (what: string) => Promise<void>;
  open: (opens: Opens) => void;
  leave: () => void;
};

export const OPENS_BY_WANT: Record<Want, Opens> = {
  [Want.NewApp]: Opens.Deck,
  [Want.ThisProject]: Opens.Canvas
};

export const SKIP_WORD = 'skip';
export const MAX_FINDINGS = 2;

export const firstRun = $state<{ context: FirstRunContext | null }>({ context: null });

const doneKey = (project: string) => `feega.firstrun.done.${project}`;
const personKey = 'feega.firstrun.how';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
}

export const firstRunDone = (project: string): boolean => read(doneKey(project)) !== null;

export const finishFirstRun = (project: string) => write(doneKey(project), '1');

export const knownHow = (): Decide | null => Object.values(Decide).find((one) => one === read(personKey)) ?? null;

export const rememberHow = (how: Decide) => write(personKey, how);

const PROBE_ROUTE = 'feega-not-found';
const FAILING_KINDS = new Set(['exception', 'request']);
const FAILED_STATUS = 400;

export const failingLine = (heard: Record<string, { route: string; report: CheckReport }>): string | null => {
  for (const one of Object.values(heard)) {
    const broken = one.report.errors.find((item) => FAILING_KINDS.has(item.kind) && (item.status === undefined || item.status >= FAILED_STATUS) && !one.report.path.includes(PROBE_ROUTE));
    if (broken) {
      return `The page ${one.report.path} shows an error: ${broken.message.slice(0, 80)}. Let me fix it`;
    }
  }

  return null;
};

export const findingsOf = (found: string[]): string[] => found.slice(0, MAX_FINDINGS);

export const newAppRequest = (what: string, how: Decide): string => `I want to make a new app: ${what}. ${how === Decide.Swipe ? 'Show me choices, I will swipe.' : "Let's talk it through."}`;
