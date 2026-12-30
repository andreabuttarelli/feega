import { ViewStepKind, type InnerScroll, type ViewState, type ViewStep } from './view';

export enum Held {
  Submit = 'submit',
  Destructive = 'destructive'
}

export enum Outcome {
  Done = 'done',
  Held = 'held',
  Failed = 'failed'
}

export type Result = { outcome: Outcome.Done } | { outcome: Outcome.Held; index: number; held: Held } | { outcome: Outcome.Failed; index: number };

export type Driver = {
  act: (step: ViewStep) => Promise<{ ok: boolean }>;
  scroll: (top: number, inner: InnerScroll[], to?: string) => Promise<boolean>;
};

const DESTRUCTIVE = /\b(delete|remove|destroy|erase|pay|purchase|buy|checkout|subscribe|unsubscribe|cancel (my |the )?(plan|subscription|account))\b/i;
const ORDER = /\border\b/i;
const ORDER_PAGE = /^Click '?order( (history|status|details|summary))?'?$/i;

const destructive = ({ label, link }: ViewStep): boolean => DESTRUCTIVE.test(label) || (ORDER.test(label) && !(link && ORDER_PAGE.test(label)));

export function holdOf(step: ViewStep): Held | null {
  if (step.kind === ViewStepKind.Submit) {
    return Held.Submit;
  }

  return step.kind === ViewStepKind.Click && destructive(step) ? Held.Destructive : null;
}

export async function replayView(state: ViewState, driver: Driver, approved: ReadonlySet<number>): Promise<Result> {
  for (const [index, step] of state.steps.entries()) {
    const held = holdOf(step);
    if (held !== null && !approved.has(index)) {
      return { outcome: Outcome.Held, index, held };
    }
    const done = await driver.act(step);
    if (!done.ok) {
      return { outcome: Outcome.Failed, index };
    }
  }
  const scrolled = await driver.scroll(state.scroll.top, state.scroll.inner, state.scroll.to);

  return scrolled ? { outcome: Outcome.Done } : { outcome: Outcome.Failed, index: state.steps.length };
}

const HELD_WHY: Record<Held, string> = { [Held.Submit]: 'submits a form', [Held.Destructive]: 'changes or deletes data' };

export const heldNotes = (state: ViewState): string[] =>
  state.steps.flatMap((step, index) => {
    const held = holdOf(step);

    return held ? [`Step ${index + 1} (${step.label}) ${HELD_WHY[held]}: the view stops before it until the user clicks Run it.`] : [];
  });
