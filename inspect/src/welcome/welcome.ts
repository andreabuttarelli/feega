import { Place } from '../agents/agent-place-kind';
import type { AppClue } from './app-clues';

export enum Goal {
  Interface = 'interface',
  Paths = 'paths',
  Boards = 'boards',
  Data = 'data',
  View = 'view'
}

export enum StepId {
  Flows = 'flows',
  Board = 'board',
  Data = 'data',
  View = 'view'
}

export enum Phase {
  New = 'new',
  Later = 'later',
  Working = 'working',
  Ready = 'ready',
  Partial = 'partial',
  Closed = 'closed'
}

export enum Stage {
  Goals = 'goals',
  Origin = 'origin',
  Consent = 'consent'
}

export type Component = { name: string; file: string };

export type Facts = { framework: string | null; pages: string[]; components: Component[]; colours: string[]; fonts: string[]; dataFiles: string[]; running: boolean };

export type Step = { id: StepId; label: string; folder: string; count: number };

export type Made = { id: string; name: string };

export type AllMade = Partial<Record<StepId, Made[]>>;

export type Missing = Partial<Record<StepId, number>>;

export type AiNote = { line: string; buyUrl: string | null };

export type Welcome = { phase: Phase; scanned: boolean; goals: Goal[]; steps: Step[]; wish: string; facts: Facts | null; missing: Missing; apps: AppClue[]; components: Component[]; dataFiles: string[]; made: AllMade; askOrigin: boolean; note?: AiNote; error?: string };

export const FRESH: Welcome = { phase: Phase.New, scanned: false, goals: [], steps: [], wish: '', facts: null, missing: {}, apps: [], components: [], dataFiles: [], made: {}, askOrigin: false };

type GoalSpec = { label: string; detail: string; place: Place; step: StepId | null; fits: (facts: Facts) => boolean; tryLabel: string; tryText: string };

const MOST_FLOWS = 3;

const flowsIn = ({ pages }: Facts): number => Math.min(MOST_FLOWS, Math.max(pages.length - 1, 1));

const onScreen = ({ pages, components, running }: Facts): boolean => pages.length > 0 || (running && components.length > 0);

export const GOALS: Record<Goal, GoalSpec> = {
  [Goal.Interface]: {
    label: 'Change the UI',
    detail: 'Click an element, edit it, and the code changes',
    place: Place.Design,
    step: null,
    fits: onScreen,
    tryLabel: 'Open the editor',
    tryText: 'Click a text on the page and change its size or colour on the right. The change lands in your code, and undo takes it back.'
  },
  [Goal.Paths]: {
    label: 'Check the UX',
    detail: 'See the main paths of the app as a map',
    place: Place.Flows,
    step: StepId.Flows,
    fits: (facts) => facts.running && onScreen(facts),
    tryLabel: 'Open Flows',
    tryText: 'Click a screen on the map and ask me what a new visitor would find hard there.'
  },
  [Goal.Boards]: {
    label: 'Design freely',
    detail: 'Moving posts in your colours, on a free board',
    place: Place.Board,
    step: StepId.Board,
    fits: () => true,
    tryLabel: 'Open the board',
    tryText: 'Double click the title of a post and write your own. Click its picture to change colours and speed on the right.'
  },
  [Goal.Data]: {
    label: 'Work with data',
    detail: 'See the data of the project, or bring in a CSV',
    place: Place.Data,
    step: StepId.Data,
    fits: () => true,
    tryLabel: 'Open Data',
    tryText: 'Look through the rows, then drop a CSV of yours in this chat.'
  },
  [Goal.View]: {
    label: 'A view made for you',
    detail: 'Numbers, a chart or a list you ask for',
    place: Place.Data,
    step: StepId.View,
    fits: () => true,
    tryLabel: 'Open your view',
    tryText: 'Look at the view, then tell me what to add or remove.'
  }
};

type StepSpec = { folder: string; count: (facts: Facts) => number; label: (facts: Facts, wish: string) => string; missing: (count: number) => string };

const SHOWN_FILES = 2;
const ONE = () => 1;

export const STEPS: Record<StepId, StepSpec> = {
  [StepId.Flows]: {
    folder: '.feega/flows/',
    count: flowsIn,
    label: (facts) => (flowsIn(facts) === 1 ? 'Map the main path in Flows' : `Map ${flowsIn(facts)} main paths in Flows`),
    missing: (count) => (count === 1 ? '1 flow is missing' : `${count} flows are missing`)
  },
  [StepId.Board]: { folder: '.feega/boards/', count: ONE, label: () => 'Make a board of posts with your colours, font and components', missing: () => 'The board is missing' },
  [StepId.Data]: {
    folder: '.feega/views/',
    count: ({ dataFiles }) => (dataFiles.length ? 1 : 0),
    label: ({ dataFiles }) => (dataFiles.length ? `Make a table of ${dataFiles.slice(0, SHOWN_FILES).join(' and ')}` : 'Look for the data of this project and make a table of it'),
    missing: () => 'The table is missing'
  },
  [StepId.View]: { folder: '.feega/views/', count: ONE, label: (_, wish) => `Make a view: ${wish}`, missing: () => 'Your view is missing' }
};

export const goalsFor = (facts: Facts): Goal[] => Object.values(Goal).filter((goal) => GOALS[goal].fits(facts));

export function stepsFor(goals: Goal[], facts: Facts, wish: string): Step[] {
  return goalsFor(facts).flatMap((goal) => {
    const { step } = GOALS[goal];
    const undescribed = goal === Goal.View && wish.trim() === '';
    if (!goals.includes(goal) || step === null || undescribed) {
      return [];
    }
    const { folder, label, count } = STEPS[step];

    return [{ id: step, label: label(facts, wish.trim()), folder, count: count(facts) }];
  });
}

export const SURPRISE = 'surprise';

export type Surprise = { steps: Step[]; goals: Goal[]; why: string };

const MANY_PAGES = 3;

type Reason = { goal: Goal; fits: (facts: Facts) => boolean; why: (facts: Facts) => string };

const ALSO: Reason[] = [
  { goal: Goal.Paths, fits: (facts) => GOALS[Goal.Paths].fits(facts) && facts.pages.length >= MANY_PAGES, why: ({ pages }) => `a map of the main paths, because the app has ${pages.length} pages` },
  { goal: Goal.Data, fits: ({ dataFiles }) => dataFiles.length > 0, why: ({ dataFiles }) => `a table, because I found ${dataFiles[0]}` },
  { goal: Goal.Paths, fits: GOALS[Goal.Paths].fits, why: () => 'a map of the main path' }
];

export function surpriseFor(facts: Facts): Surprise {
  const also = ALSO.find(({ fits }) => fits(facts));
  const goals = [Goal.Boards, ...(also ? [also.goal] : [])];
  const steps = goals.flatMap((goal) => stepsFor([goal], facts, ''));

  return { goals, steps, why: `I'll make a board of posts in your style${also ? `, then ${also.why(facts)}` : ''}.` };
}

const counted = (count: number, one: string): string => `${count} ${count === 1 ? one : `${one}s`}`;

const article = (word: string): string => (/^[aeiou]/i.test(word) ? 'an' : 'a');

export function foundLine({ framework, pages, components, running }: Facts): string {
  const parts = [pages.length > 1 && counted(pages.length, 'page'), components.length && counted(components.length, 'component')].filter(Boolean);
  const project = framework ? `${article(framework)} ${framework} project` : 'your project';
  const asleep = running ? '' : ' It is not running yet.';
  if (parts.length === 0) {
    return `I see ${project}${pages.length ? '' : ', with no pages yet'}.${asleep}`;
  }

  return `I found ${project} with ${parts.join(' and ')}.${asleep}`;
}

export const helloOf = (name: string): string => `Hi, I'm ${name}. Your work is on the right, and you can keep at it while we talk.`;

export const WITHOUT_AN_APP = 'Design freely on a board, or ask me here to make something for you.';

export const WHAT_YOU_CAN_DO = 'Click anything on the page to change it, or ask me here, and the code changes with it. Flows maps your paths, and Boards is for free design.';

export const FIRST_QUESTION = 'What do you want to do first?';

export function unfinishedLine(missing: Missing): string | null {
  const lines = Object.values(StepId).flatMap((id) => (missing[id] ? [STEPS[id].missing(missing[id])] : []));
  if (lines.length === 0) {
    return null;
  }

  return `${lines.join('. ')}. Shall I finish?`;
}

export const goalOfStep = (id: StepId): Goal => Object.values(Goal).find((goal) => GOALS[goal].step === id)!;

type Line = { label: string; steps: StepId[] };

const MADE_LINES: Line[] = [
  { label: 'Paths', steps: [StepId.Flows] },
  { label: 'Board', steps: [StepId.Board] },
  { label: 'Data', steps: [StepId.Data, StepId.View] }
];

export type MadeLine = { label: string; links: (Made & { goal: Goal })[] };

export const madeLines = (made: AllMade): MadeLine[] =>
  MADE_LINES.map(({ label, steps }) => ({ label, links: steps.flatMap((step) => (made[step] ?? []).map((one) => ({ ...one, goal: goalOfStep(step) }))) })).filter(({ links }) => links.length > 0);

export const firstTry = (goals: Goal[], made: AllMade): { goal: Goal; id?: string } | null => {
  const goal = Object.values(Goal).find((one) => goals.includes(one) && (GOALS[one].step === null || made[GOALS[one].step]?.length));

  return goal ? { goal, id: GOALS[goal].step === null ? undefined : made[GOALS[goal].step]?.[0]?.id } : null;
};
