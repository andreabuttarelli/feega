import { StepKind, type Flow } from '../host/flow-record';
import { Fault, type Failure } from './flow-status';
import { isLoginPath } from '../login-page';

export type ReplayAction = { kind: StepKind; src: string | null; value?: string; nth?: number; name?: string; until?: string };

export type PageRect = { x: number; y: number; w: number; h: number };

export type ActResult = { ok: boolean; url?: string; error?: string; rect?: PageRect; title?: string; text?: string; elements?: unknown[] };

export type ReplayDriver = {
  open: (url: string) => Promise<string | void>;
  act: (step: ReplayAction) => Promise<ActResult>;
  shot: () => Promise<string | null>;
};

export type Replayed = { images: Record<number, string>; failure: Failure | null };

const QUERY_OR_HASH = /[?#].*$/;

const pathOf = (url: string) => url.replace(QUERY_OR_HASH, '');

export async function replayFlow(flow: Flow, driver: ReplayDriver): Promise<Replayed> {
  const images: Record<number, string> = {};
  const landed = await driver.open(flow.start);
  if (landed && isLoginPath(landed) && !isLoginPath(flow.start)) {
    return { images, failure: { index: 0, fault: Fault.WrongRoute, expected: pathOf(flow.start), got: pathOf(landed) } };
  }

  for (let i = 0; i < flow.steps.length; i++) {
    const picture = await driver.shot();
    if (picture === null) {
      return { images, failure: { index: Math.max(i - 1, 0), fault: Fault.Error } };
    }
    images[i] = picture;
    const step = flow.steps[i];
    if (step.kind === StepKind.Navigate) {
      continue;
    }
    const done = await driver.act({ kind: step.kind, src: step.src, value: step.value, nth: step.nth, name: step.name, until: flow.steps[i + 1]?.url });
    if (!done.ok) {
      return { images, failure: { index: i, fault: done.error ? Fault.Error : Fault.NotFound } };
    }
    const expected = flow.steps[i + 1]?.url;
    const reachable = flow.steps.slice(i + 1).map((later) => pathOf(later.url));
    if (done.url && expected && !reachable.includes(pathOf(done.url))) {
      return { images, failure: { index: i, fault: Fault.WrongRoute, expected: pathOf(expected), got: pathOf(done.url) } };
    }
  }

  return { images, failure: null };
}
