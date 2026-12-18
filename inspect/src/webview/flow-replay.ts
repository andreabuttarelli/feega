import { StepKind, boxOf, type Flow, type StepBox } from '../host/flow-record';
import { Fault, type Failure } from './flow-status';
import { isLoginPath } from '../login-page';
import { hostedRoute } from './external-pages';

export type ReplayAction = { kind: StepKind; src: string | null; value?: string; nth?: number; name?: string; until?: string };

export type PageRect = { x: number; y: number; w: number; h: number };

export type ActResult = { ok: boolean; url?: string; error?: string; rect?: PageRect; hit?: PageRect; title?: string; text?: string; elements?: unknown[] };

export type ExternalPicture = { png: string } | { error: string };

export type ReplayDriver = {
  open: (url: string) => Promise<string | void>;
  act: (step: ReplayAction) => Promise<ActResult>;
  shot: () => Promise<string | null>;
  external?: (url: string) => Promise<ExternalPicture>;
};

export type Replayed = { images: Record<number, string>; failure: Failure | null; external?: number[]; boxes?: Record<number, StepBox> };

export const NO_EXTERNAL_BROWSER = 'No browser found. Install Chrome or Edge to picture pages on other sites.';

const ARRIVALS = new Set([StepKind.Navigate, StepKind.Open]);

const QUERY_OR_HASH = /[?#].*$/;

const QUOTED_NAME = /'(.+)'/;

const TRUNCATION_MARK = /\u2026$/;

const nameOf = (step: Flow['steps'][number]) => step.name ?? QUOTED_NAME.exec(step.label)?.[1]?.replace(TRUNCATION_MARK, '');

const pathOf = (url: string) => url.replace(QUERY_OR_HASH, '');

const ANOTHER_SITE = /^https?:\/\//;

export async function replayFlow(recorded: Flow, driver: ReplayDriver, stopAt = recorded.steps.length, hosted = hostedRoute): Promise<Replayed> {
  const flow = { ...recorded, start: hosted(recorded.start) ?? recorded.start, steps: recorded.steps.map((step) => ({ ...step, url: hosted(step.url) ?? step.url })) };
  const images: Record<number, string> = {};
  const external: number[] = [];
  const boxes: Record<number, StepBox> = {};
  const landed = await driver.open(flow.start);
  if (landed && isLoginPath(landed) && !isLoginPath(flow.start)) {
    return { images, external, boxes, failure: { index: 0, fault: Fault.WrongRoute, expected: pathOf(flow.start), got: pathOf(landed) } };
  }

  let current = flow.start;
  for (let i = 0; i < flow.steps.length; i++) {
    const own = flow.steps[i].url;
    if (ANOTHER_SITE.test(own)) {
      const picture = await (driver.external?.(own) ?? { error: NO_EXTERNAL_BROWSER });
      if ('error' in picture) {
        return { images, external, boxes, failure: { index: i, fault: Fault.External, got: own, detail: picture.error } };
      }
      images[i] = picture.png;
      external.push(i);
      current = own;
      if (i === stopAt) {
        break;
      }
      continue;
    }
    if (i > 0 && pathOf(own) !== pathOf(current)) {
      current = (await driver.open(own)) || own;
    }
    current = own;
    const picture = await driver.shot();
    if (picture === null) {
      return { images, external, boxes, failure: { index: Math.max(i - 1, 0), fault: Fault.Error } };
    }
    images[i] = picture;
    if (i === stopAt) {
      break;
    }
    const step = flow.steps[i];
    if (ARRIVALS.has(step.kind)) {
      continue;
    }
    const done = await driver.act({ kind: step.kind, src: step.src, value: step.value, nth: step.nth, name: nameOf(step), until: flow.steps[i + 1]?.url });
    const box = boxOf(done.hit, flow.viewport);
    if (box) {
      boxes[i] = box;
    }
    if (!done.ok) {
      return { images, external, boxes, failure: { index: i, fault: done.error ? Fault.Error : Fault.NotFound } };
    }
    const expected = flow.steps[i + 1]?.url;
    current = done.url ?? expected ?? current;
    const reachable = flow.steps.slice(i + 1).map((later) => pathOf(later.url));
    if (done.url && expected && !reachable.includes(pathOf(done.url))) {
      return { images, external, boxes, failure: { index: i, fault: Fault.WrongRoute, expected: pathOf(expected), got: pathOf(done.url) } };
    }
  }

  return { images, external, boxes, failure: null };
}
