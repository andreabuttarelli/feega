export enum Want {
  NewApp = 'make a new app',
  ThisProject = 'work on this project',
  Mine = 'make Feega mine'
}

export enum Decide {
  Swipe = 'show me choices, I swipe',
  Talk = "let's talk"
}

export enum Step {
  Ask = 'ask',
  AppWhat = 'app what',
  AppHow = 'app how',
  Findings = 'findings',
  Mine = 'mine'
}

export enum Opens {
  Deck = 'deck',
  Canvas = 'canvas',
  OwnView = 'own view'
}

export type FirstRunContext = {
  project: string;
  findings: string[];
  examples: string[];
  newProjectOn: boolean;
  ask: (text: string) => void;
  open: (opens: Opens) => void;
  leave: () => void;
};

export const OPENS_BY_WANT: Record<Want, Opens> = {
  [Want.NewApp]: Opens.Deck,
  [Want.ThisProject]: Opens.Canvas,
  [Want.Mine]: Opens.OwnView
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

export const findingsOf = (found: string[]): string[] => found.slice(0, MAX_FINDINGS);

export const newAppRequest = (what: string, how: Decide): string => `I want to make a new app: ${what}. ${how === Decide.Swipe ? 'Show me choices, I will swipe.' : "Let's talk it through."}`;

export const ownViewRequest = (wish: string): string => `Make me an own view of this project that shows: ${wish}. Pin it to the views.`;
