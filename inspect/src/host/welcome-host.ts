import { Onboarding } from '../messages';
import type { AppClue } from '../welcome/app-clues';
import { TALK_BRIEF, setupBrief } from '../welcome/brief';
import { originDue, type Known } from '../welcome/origin';
import { FRESH, GOALS, Phase, type AiNote, StepId, type Component, type Facts, type Goal, type Made, type Missing, type Step, type Welcome } from '../welcome/welcome';
import type { OnboardingStore } from './onboarding';

export type Inventory = { flows: Made[]; boards: Made[]; views: Made[] };

export type SavedWelcome = Pick<Welcome, 'phase' | 'goals' | 'steps' | 'wish' | 'facts'> & { before: Inventory };

export type SetupAsk = { goals: Goal[]; steps: Step[]; facts: Facts; wish: string; why?: string };

export type WelcomeDeps = {
  onboarding: OnboardingStore;
  store: { load: () => SavedWelcome | undefined; save: (saved: SavedWelcome) => unknown };
  inventory: () => Promise<Inventory>;
  clues: () => Promise<AppClue[]>;
  dataFiles: () => Promise<string[]>;
  known: () => Promise<Omit<Known, 'asked'>>;
  components: () => Promise<Component[]>;
  drawn: () => Promise<unknown>;
  note?: () => Promise<AiNote | null>;
  talked: () => boolean;
  stop: () => Promise<unknown>;
  setup: (text: string) => Promise<{ reply: string } | { error: string }>;
  exchange: (typed: string, reply: string) => Promise<unknown>;
  shown: (welcome: Welcome) => unknown;
  claim?: () => boolean | Promise<boolean>;
};

const EMPTY: Inventory = { flows: [], boards: [], views: [] };

const CLOSED: Welcome = { ...FRESH, phase: Phase.Closed };

const CLAIM: SavedWelcome = { phase: Phase.New, goals: [], steps: [], wish: '', facts: null, before: EMPTY };

const KEEP_WORKING = 'You can keep working while I do this.';
const STARTED = `On it. ${KEEP_WORKING}`;
const NOTHING_TO_WRITE = 'Nothing to set up for that. Your turn.';
const LATER_ASKED = 'Later';
const LATER_REPLY = 'Okay. Nothing was written. Ask me when you want it.';
const FINISH_ASKED = 'Finish the setup';

const HOLDER: Record<StepId, keyof Inventory> = { [StepId.Flows]: 'flows', [StepId.Board]: 'boards', [StepId.Data]: 'views', [StepId.View]: 'views' };

type Outcome = { missing: Missing; made: Welcome['made'] };

export function outcomeOf(steps: Step[], before: Inventory, now: Inventory): Outcome {
  const left: Inventory = { flows: [], boards: [], views: [] };
  (Object.keys(left) as (keyof Inventory)[]).forEach((holder) => (left[holder] = now[holder].filter(({ id }) => !before[holder].some((one) => one.id === id))));

  return steps.reduce<Outcome>(
    ({ missing, made }, { id, count }) => {
      const taken = left[HOLDER[id]].splice(0, Math.max(count, 1));
      const short = Math.max(count - taken.length, 0);

      return { missing: { ...missing, ...(short && { [id]: short }) }, made: { ...made, ...(taken.length > 0 && { [id]: taken }) } };
    },
    { missing: {}, made: {} }
  );
}

const SURPRISE_ASKED = 'Surprise me';

const typedOf = ({ goals, wish }: SetupAsk): string => [...goals.map((goal) => GOALS[goal].label), ...(wish.trim() ? [wish.trim()] : [])].join('. ');

const claimedOn = new WeakSet<object>();

export function welcomeHost(deps: WelcomeDeps) {
  let working = false;
  let opening = false;
  let current: Welcome = CLOSED;

  const show = (next: Welcome) => ((current = next), deps.shown(next));

  async function claim(): Promise<boolean> {
    if (deps.claim) {
      return deps.claim();
    }
    if (claimedOn.has(deps.onboarding) || claimedOn.has(deps.store)) {
      return false;
    }
    if (deps.store.load()?.phase === Phase.New) {
      return false;
    }
    if (deps.onboarding.claim && !(await deps.onboarding.claim())) {
      return false;
    }
    claimedOn.add(deps.onboarding);
    claimedOn.add(deps.store);
    deps.store.save(CLAIM);

    return true;
  }

  async function found(saved: SavedWelcome): Promise<Welcome> {
    return { ...FRESH, ...saved, ...outcomeOf(saved.steps, saved.before, await deps.inventory()) };
  }

  async function reopened(saved: SavedWelcome): Promise<Welcome> {
    const welcome = await found(saved);
    const unfinished = Object.keys(welcome.missing).length > 0;

    return saved.phase !== Phase.Closed && saved.phase !== Phase.Later && unfinished ? { ...welcome, phase: Phase.Partial } : CLOSED;
  }

  async function open(): Promise<void> {
    if (working) {
      await show(current);
      return;
    }
    if (opening || current.phase === Phase.New) {
      return;
    }
    opening = true;
    try {
      await openNow();
    } finally {
      opening = false;
    }
  }

  async function openNow(): Promise<void> {
    const saved = deps.store.load();
    if (saved?.phase === Phase.New) {
      await show(CLOSED);
      return;
    }
    if (saved?.phase === Phase.Working) {
      await deps.stop();
      deps.store.save({ ...saved, phase: Phase.Partial });
    }
    if (saved) {
      await show(await reopened(saved));
      return;
    }
    const state = await deps.onboarding.read();
    if (state === Onboarding.Met || (state === Onboarding.Seen && deps.talked())) {
      await show(CLOSED);
      return;
    }
    if (!(await claim())) {
      await show(CLOSED);
      return;
    }
    await deps.onboarding.markSeen();
    await show(FRESH);
    await deps.drawn();
    const [apps, dataFiles, components, known, note] = await Promise.all([deps.clues().catch(() => []), deps.dataFiles().catch(() => []), deps.components().catch(() => []), deps.known().catch(() => ({ figmaTokens: false, team: false })), deps.note?.().catch(() => null) ?? null]);
    current.phase === Phase.New && (await show({ ...FRESH, scanned: true, apps, dataFiles, components, askOrigin: originDue({ ...known, asked: false }), ...(note && { note }) }));
  }

  async function run(ask: SetupAsk, before: Inventory): Promise<void> {
    const kept = { goals: ask.goals, steps: ask.steps, wish: ask.wish, facts: ask.facts, before };
    const apps = current.apps;
    working = true;
    try {
      deps.store.save({ ...kept, phase: Phase.Working });
      await show({ ...FRESH, ...kept, apps, phase: Phase.Working });
      const outcome = await deps.setup(setupBrief(ask.steps, ask.facts, ask.wish));
      const result = await found({ ...kept, phase: Phase.Working });
      const phase = Object.keys(result.missing).length ? Phase.Partial : Phase.Ready;
      deps.store.save({ ...kept, phase });
      await show({ ...result, apps, phase, ...('error' in outcome && { error: outcome.error }) });
    } finally {
      working = false;
    }
  }

  async function start(ask: SetupAsk): Promise<void> {
    if (working) {
      return;
    }
    await deps.onboarding.markSeen();
    if (ask.steps.length === 0) {
      deps.store.save({ phase: Phase.Ready, goals: ask.goals, steps: [], wish: '', facts: ask.facts, before: EMPTY });
      await deps.exchange(typedOf(ask), NOTHING_TO_WRITE);
      await show({ ...FRESH, apps: current.apps, goals: ask.goals, phase: Phase.Ready });
      return;
    }
    await (ask.why ? deps.exchange(SURPRISE_ASKED, `${ask.why} ${KEEP_WORKING}`) : deps.exchange(typedOf(ask), STARTED));
    await run(ask, await deps.inventory());
  }

  async function later(ask: SetupAsk): Promise<void> {
    await deps.onboarding.markSeen();
    deps.store.save({ phase: Phase.Later, goals: ask.goals, steps: ask.steps, wish: ask.wish, facts: ask.facts, before: await deps.inventory() });
    ask.goals.length > 0 && (await deps.exchange(LATER_ASKED, LATER_REPLY));
    await show(CLOSED);
  }

  async function finish(): Promise<void> {
    const saved = deps.store.load();
    if (!saved?.facts || working) {
      return;
    }
    const { missing } = await found(saved);
    const steps = saved.steps.flatMap((step) => (missing[step.id] ? [{ ...step, count: missing[step.id]! }] : []));
    await deps.exchange(FINISH_ASKED, STARTED);
    await run({ goals: saved.goals, steps, facts: saved.facts, wish: saved.wish }, await deps.inventory());
  }

  async function close(): Promise<void> {
    const saved = deps.store.load();
    await deps.onboarding.markSeen();
    deps.store.save({ goals: [], steps: [], wish: '', facts: null, before: EMPTY, ...saved, phase: Phase.Closed });
    await show(CLOSED);
  }

  async function talked(): Promise<string | undefined> {
    if (current.phase !== Phase.New) {
      return undefined;
    }
    await close();

    return TALK_BRIEF;
  }

  return { open, start, later, finish, close, talked, phase: () => current.phase };
}
