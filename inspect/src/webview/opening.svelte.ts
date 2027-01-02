import { Place } from './ai-view';
import { LABEL, StepState, type Step } from '../../../packages/opening-progress/src';

export const OPENING_PATH = '/__feega/opening';
export const OPENING_POLL_MS = 1000;
export const OPENING_RETRY_MS = 300;
const OPENING_META = 'meta[name="feega-opening"]';
const DEFAULT_STEP = 'opening your project';

export type OpeningReply = {
  name?: string;
  steps?: Step[];
  problem?: { message: string } | null;
  pictures?: boolean;
  back?: string;
  next?: string;
};

const GONE: ReadonlySet<number> = new Set([401, 403, 404]);
const GONE_LINE = 'This project is not open to you any more.';

export const isOpeningPage = (): boolean => typeof document !== 'undefined' && document.querySelector(OPENING_META) !== null;

export function stepLineOf(steps: Step[]): string {
  const active = steps.find((step) => step.state === StepState.Active);
  if (active && LABEL[active.id]) {
    return LABEL[active.id];
  }

  const lastDone = [...steps].reverse().find((step) => step.state === StepState.Done);
  if (lastDone && LABEL[lastDone.id]) {
    return LABEL[lastDone.id];
  }

  return DEFAULT_STEP;
}

export const opening = $state({
  active: isOpeningPage(),
  ready: false,
  name: null as string | null,
  stepLine: DEFAULT_STEP,
  problem: null as { message: string } | null,
  pictures: true,
  back: null as string | null
});

let timer: ReturnType<typeof setInterval> | null = null;

function stopPolling() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

export function markHostReady() {
  if (!opening.ready) {
    opening.ready = true;
    stopPolling();
  }
}

async function pollOnce() {
  if (!opening.active || opening.ready) {
    stopPolling();
    return;
  }

  const response = await fetch(OPENING_PATH, { cache: 'no-store' }).catch(() => null);
  if (response && GONE.has(response.status)) {
    stopPolling();
    opening.problem = { message: GONE_LINE };
    return;
  }
  if (!response?.ok) {
    return;
  }

  const body = (await response.json().catch(() => null)) as OpeningReply | null;
  if (!body) {
    return;
  }

  if (body.next) {
    stopPolling();
    location.replace(body.next);
    return;
  }

  if (typeof body.name === 'string' && body.name) {
    opening.name = body.name;
  }
  if (Array.isArray(body.steps)) {
    opening.stepLine = stepLineOf(body.steps);
  }
  opening.problem = body.problem ?? null;
  if (typeof body.pictures === 'boolean') {
    opening.pictures = body.pictures;
  }
  if (typeof body.back === 'string') {
    opening.back = body.back;
  }
}

export function startOpening(): () => void {
  if (!opening.active || opening.ready) {
    return () => undefined;
  }

  void pollOnce();
  timer = setInterval(() => void pollOnce(), OPENING_POLL_MS);

  return stopPolling;
}

export function placeNow(agentsHeard: boolean): Place {
  if (!opening.active || agentsHeard) {
    return Place.Open;
  }

  return opening.problem && !opening.ready ? Place.Stopped : Place.Opening;
}
