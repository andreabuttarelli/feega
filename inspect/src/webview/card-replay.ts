import { BRIDGE_READY, OPEN_PATH, PAGE_STATE, PATH_OPENED } from '../messages';
import type { PathStep } from './branch-path';
import type { CardPlan } from './state-card';

export enum Reach {
  Pending = 'pending',
  Held = 'held',
  Broken = 'broken'
}

export enum Why {
  NotFound = 'not-found',
  NoOpen = 'no-open',
  Silent = 'silent'
}

export type Failure = { reason: Why; step: string };

export type Reached = { reach: Reach; failure: Failure | null };

type CardWindow = { postMessage: (message: unknown, origin: string) => void };

type CardFrame = { card: string; win: CardWindow; origin: string };

type Heard = { source: unknown; data: Record<string, unknown> | null };

type Deps = {
  frames: () => CardFrame[];
  plans: () => Record<string, CardPlan>;
  listen: (handler: (event: Heard) => void) => () => void;
  changed: (card: string, reached: Reached) => void;
  timeoutMs?: number;
};

type Stage = { win: unknown; forced: boolean; waiting: number | null; timer: ReturnType<typeof setTimeout> | null };

const ANSWER_TIMEOUT_MS = 10000;
const SILENT_STEP = 'the page';

const PENDING: Reached = { reach: Reach.Pending, failure: null };
const HELD: Reached = { reach: Reach.Held, failure: null };

const brokenBy = (failure: Failure): Reached => ({ reach: Reach.Broken, failure });

const stepMessage = ({ act, ...rest }: PathStep) => ({ ...rest, kind: act });

export function cardReplay({ frames, plans, listen, changed, timeoutMs = ANSWER_TIMEOUT_MS }: Deps) {
  const stages = new Map<string, Stage>();
  let next = 0;

  const stageOf = (card: string, win: unknown): Stage => {
    const known = stages.get(card);
    if (known && known.win === win) {
      return known;
    }
    const fresh: Stage = { win, forced: false, waiting: null, timer: null };
    stages.set(card, fresh);

    return fresh;
  };

  const settle = (card: string, stage: Stage, reached: Reached) => {
    if (stage.timer) {
      clearTimeout(stage.timer);
    }
    stage.waiting = null;
    stage.timer = null;
    changed(card, reached);
  };

  function open(frame: CardFrame, stage: Stage, plan: CardPlan) {
    const id = ++next;
    stage.waiting = id;
    stage.timer = setTimeout(() => stage.waiting === id && settle(frame.card, stage, brokenBy({ reason: Why.Silent, step: SILENT_STEP })), timeoutMs);
    frame.win.postMessage({ type: OPEN_PATH, id, steps: plan.steps.map(stepMessage), hold: plan.hold }, frame.origin);
  }

  function ready(frame: CardFrame) {
    const plan = plans()[frame.card];
    if (!plan) {
      return;
    }
    const stage = stageOf(frame.card, frame.win);
    if (plan.forced && !stage.forced) {
      stage.forced = true;
      changed(frame.card, PENDING);
      frame.win.postMessage({ type: PAGE_STATE, state: plan.forced }, frame.origin);
      return;
    }
    if (plan.steps.length === 0) {
      changed(frame.card, HELD);
      return;
    }
    changed(frame.card, PENDING);
    open(frame, stage, plan);
  }

  function opened(frame: CardFrame, data: Record<string, unknown>) {
    const stage = stages.get(frame.card);
    if (!stage || stage.waiting !== data.id) {
      return;
    }
    settle(frame.card, stage, data.ok ? HELD : brokenBy({ reason: data.reason as Why, step: String(data.step) }));
  }

  const stop = listen(({ source, data }) => {
    const frame = frames().find((one) => one.win === source);
    if (!frame || !data) {
      return;
    }
    if (data.type === BRIDGE_READY && !data.focus) {
      ready(frame);
    }
    if (data.type === PATH_OPENED) {
      opened(frame, data);
    }
  });

  return {
    reset(card: string) {
      const stage = stages.get(card);
      if (stage?.timer) {
        clearTimeout(stage.timer);
      }
      stages.delete(card);
      changed(card, PENDING);
    },

    close() {
      stages.forEach((stage) => stage.timer && clearTimeout(stage.timer));
      stop();
    }
  };
}
