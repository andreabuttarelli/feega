import { Reveal, StepKind, boxOf, isHeadlessStep, labelOf, type Flow, type Inserted, type Step, type StepBox } from '../host/flow-record';
import { scrollNeeded } from './flow-fold';
import { Fault, type Failure } from './flow-status';
import { isLoginPath } from '../login-page';
import { hostedRoute } from './external-pages';

export enum ReplayKind {
  Peek = 'peek'
}

export type ReplayAction = { kind: StepKind | ReplayKind; src: string | null; value?: string; nth?: number; name?: string; submits?: boolean; until?: string; scroll?: number; gesture?: Step['gesture'] };

export type PageRect = { x: number; y: number; w: number; h: number };

export type Toggle = { src: string | null; name: string; hit?: PageRect };

export type ActResult = { ok: boolean; inner?: { selector: string; top: number; left: number }[]; url?: string; error?: string; rect?: PageRect; hit?: PageRect; toggle?: Toggle; scrollY?: number; title?: string; text?: string; elements?: unknown[] };

export type ExternalPicture = { png: string } | { error: string };

export type ReplayDriver = {
  open: (url: string) => Promise<string | void>;
  act: (step: ReplayAction) => Promise<ActResult>;
  shot: () => Promise<string | null>;
  external?: (url: string) => Promise<ExternalPicture>;
};

export type Replayed = { images: Record<number, string>; failure: Failure | null; external?: number[]; boxes?: Record<number, StepBox | null>; scrolls?: Record<number, number>; inserted?: Inserted[] };

export const NO_EXTERNAL_BROWSER = 'No browser found. Install Chrome or Edge to picture pages on other sites.';

const ACTED = new Set([StepKind.Click, StepKind.Submit, StepKind.Input]);

const MAX_PREPARATIONS = 3;

const arrives = (step: Step) => step.kind === StepKind.Navigate || (step.kind === StepKind.Open && !nameOf(step));

const aimed = (step: Step) => !arrives(step) && step.kind !== StepKind.Scroll;

const peekOf = (step: Step): ReplayAction => ({ kind: ReplayKind.Peek, src: step.src, nth: step.nth, name: nameOf(step), ...(step.kind === StepKind.Submit && { submits: true }) });

const QUERY_OR_HASH = /[?#].*$/;

const QUOTED_NAME = /'(.+)'/;

const TRUNCATION_MARK = /\u2026$/;

const nameOf = (step: Flow['steps'][number]) => step.name ?? QUOTED_NAME.exec(step.label)?.[1]?.replace(TRUNCATION_MARK, '');

const pathOf = (url: string) => url.replace(QUERY_OR_HASH, '');

const ANOTHER_SITE = /^https?:\/\//;

function neededStep(look: ActResult, viewport: Flow['viewport'], step: Step): Step | null {
  if (look.toggle) {
    const { src, name, hit } = look.toggle;

    return { url: step.url, kind: StepKind.Open, label: labelOf(StepKind.Open, name), src, name, box: boxOf(hit, viewport), image: '' };
  }
  const scroll = look.hit ? scrollNeeded(look.hit, look.scrollY ?? 0, viewport) : null;

  return scroll === null ? null : { url: step.url, kind: StepKind.Scroll, label: labelOf(StepKind.Scroll, nameOf(step) ?? 'element'), src: null, box: null, scroll, image: '' };
}

export type OnPicture = (index: number, png: string, boxes: Record<number, StepBox | null>) => void;

export async function replayFlow(recorded: Flow, driver: ReplayDriver, stopAt = recorded.steps.length, hosted = hostedRoute, reveal = Reveal.Hidden, onpicture: OnPicture = () => undefined): Promise<Replayed> {
  const flow = { ...recorded, start: hosted(recorded.start) ?? recorded.start, steps: recorded.steps.map((step) => ({ ...step, url: hosted(step.url) ?? step.url })) };
  const images: Record<number, string> = {};
  const external: number[] = [];
  const boxes: Record<number, StepBox | null> = {};
  const scrolls: Record<number, number> = {};
  const inserted: Inserted[] = [];
  const result = (failure: Failure | null): Replayed => ({ images, external, boxes, scrolls, inserted, failure });
  const landed = await driver.open(flow.start);
  if (landed && isLoginPath(landed) && !isLoginPath(flow.start)) {
    return result({ index: 0, fault: Fault.WrongRoute, expected: pathOf(flow.start), got: pathOf(landed) });
  }

  let current = flow.start;
  for (let i = 0; i < flow.steps.length; i++) {
    const own = flow.steps[i].url;
    if (ANOTHER_SITE.test(own)) {
      const picture = await (driver.external?.(own) ?? { error: NO_EXTERNAL_BROWSER });
      if ('error' in picture) {
        return result({ index: i + inserted.length, fault: Fault.External, got: own, detail: picture.error });
      }
      images[i + inserted.length] = picture.png;
      external.push(i + inserted.length);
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
    const step = flow.steps[i];
    let lastScroll: number | undefined;
    let waiting: PageRect | undefined;
    for (let round = 0; reveal === Reveal.Step && ACTED.has(step.kind) && !step.gesture && round < MAX_PREPARATIONS; round++) {
      const look = await driver.act(peekOf(step));
      const extra = neededStep(look, flow.viewport, step);
      waiting = look.hit;
      const place = i + inserted.length;
      if (extra?.kind === StepKind.Scroll && extra.scroll === lastScroll) {
        break;
      }
      lastScroll = extra?.scroll;
      const shown = extra ? await driver.shot() : null;
      if (!extra || shown === null) {
        break;
      }
      images[place] = shown;
      const done = await driver.act({ kind: extra.kind, src: extra.src, name: extra.name, scroll: extra.scroll });
      if (!done.ok) {
        return result({ index: place, fault: Fault.NotFound });
      }
      if (extra.kind === StepKind.Scroll && flow.steps[i - 1]?.kind === StepKind.Scroll && inserted.at(-1)?.index !== place - 1) {
        scrolls[place - 1] = extra.scroll!;
        continue;
      }
      if (extra.box) {
        boxes[place] = extra.box;
      }
      inserted.push({ index: place, step: extra });
    }
    const at = i + inserted.length;
    const picture = await driver.shot();
    if (picture === null) {
      return result({ index: Math.max(at - 1, 0), fault: Fault.Error });
    }
    images[at] = picture;
    const streamed = () => void (inserted.length === 0 && onpicture(at, picture, boxes));
    if (i === stopAt) {
      if (aimed(step)) {
        boxes[at] = boxOf(waiting ?? (await driver.act(peekOf(step))).hit, flow.viewport);
      }
      break;
    }
    if (arrives(step)) {
      streamed();
      continue;
    }
    const done = await driver.act({ kind: step.kind, src: step.src, value: step.value, nth: step.nth, name: nameOf(step), scroll: step.scroll, gesture: step.gesture && (JSON.parse(JSON.stringify(step.gesture)) as Step['gesture']), until: flow.steps[i + 1]?.url });
    if (aimed(step)) {
      boxes[at] = boxOf(done.hit ?? waiting, flow.viewport);
    }
    streamed();
    if (!done.ok) {
      return result({ index: at, fault: done.error ? Fault.Error : Fault.NotFound, ...(done.error ? { detail: done.error } : {}) });
    }
    const expected = flow.steps[i + 1]?.url;
    current = done.url ?? expected ?? current;
    const reachable = flow.steps.slice(i + 1).map((later) => pathOf(later.url));
    if (done.url && expected && !reachable.includes(pathOf(done.url))) {
      return result({ index: at, fault: Fault.WrongRoute, expected: pathOf(expected), got: pathOf(done.url) });
    }
  }

  const last = flow.steps.at(-1);
  if (stopAt < flow.steps.length || !last || last.kind === StepKind.Navigate || isHeadlessStep(last)) {
    return result(null);
  }
  const at = flow.steps.length + inserted.length;
  const appeared = ANOTHER_SITE.test(current) ? await (driver.external?.(current) ?? { error: NO_EXTERNAL_BROWSER }) : { png: await driver.shot() };
  if ('error' in appeared || appeared.png === null) {
    return result({ index: at - 1, fault: Fault.Error });
  }
  images[at] = appeared.png;
  inserted.push({ index: at, step: { url: current, kind: StepKind.Navigate, label: labelOf(StepKind.Navigate, current), src: null, box: null, image: '' } });

  return result(null);
}
