import { guarded } from '../page-effects';
import { PAGE_STATE, PAINTED } from '../messages';
import { branchesOfFrame, fullShotOf, originOfFrame, stillBlank, type FullShotAsk } from './canvas-shot';
import { NOT_FOUND_ROUTE } from './page-states';
import { pageUrlOf } from './app-address';
import { StateWay, type Snap, type SnapJob } from './canvas-snaps';
import { Context, urlIn } from './flow-context';
import { calm } from './calm';

export const THUMB_WIDTH = 720;
export const MAX_SNAP_HEIGHT = 15000;
export const LOAD_TIMEOUT_MS = 20000;
export const SETTLE_MS = 600;

export const scaleOf = (width: number) => Math.min(1, THUMB_WIDTH / width);

const hide = (frame: HTMLIFrameElement, job: SnapJob) => {
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:0;top:0;width:${job.device.w}px;height:${job.device.h}px;border:0;opacity:0;pointer-events:none;z-index:-1`;
};

const loaded = (frame: HTMLIFrameElement) =>
  new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), LOAD_TIMEOUT_MS);
    frame.addEventListener('load', () => (clearTimeout(timer), resolve(true)), { once: true });
  });

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const paintedIn = (frame: HTMLIFrameElement) =>
  new Promise<void>((resolve) => {
    const done = () => (clearTimeout(timer), window.removeEventListener('message', heard), resolve());
    const heard = (event: MessageEvent) => event.source === frame.contentWindow && event.data?.type === PAINTED && done();
    const timer = setTimeout(done, LOAD_TIMEOUT_MS);
    window.addEventListener('message', heard);
  });

const DRESS_SETTLE_MS = 300;
export type Appearance = () => Record<string, unknown>[];
export type NativeSnap = (ask: { url: string; width: number; height: number; scale: number; maxHeight: number; messages: Record<string, unknown>[] }) => Promise<{ png: string; height: number; capped: boolean } | null>;

const DEFAULT_STATE = 'default';
export const DATA_PREFIX = 'feega-data:';

let forcing: Promise<unknown> = Promise.resolve();

const targetOf = (job: SnapJob) => (job.state?.way === StateWay.Visit ? NOT_FOUND_ROUTE : job.target);

const tellFrame = (frame: HTMLIFrameElement, message: object) => {
  const origin = originOfFrame(frame);
  if (frame.contentWindow && origin && !stillBlank(frame.contentWindow)) {
    frame.contentWindow.postMessage(message, origin);
  }
};

const tell = (frame: HTMLIFrameElement, state: string) => tellFrame(frame, { type: PAGE_STATE, state });

const WIDTH_SLACK = 1.01;

async function trueWidth(frame: HTMLIFrameElement, job: SnapJob): Promise<void> {
  const probe = await fullShotOf(frame, { scale: 1, maxHeight: 1, bare: true, state: Boolean(job.state) });
  const got = 'reason' in probe ? 0 : (probe.snap.geometry?.width ?? 0);
  if (got <= 0 || job.device.w / got < WIDTH_SLACK) {
    return;
  }
  const ratio = job.device.w / got;
  frame.style.width = `${job.device.w * ratio}px`;
  frame.style.height = `${job.device.h * ratio}px`;
  await calm.rest();
  await pause(SETTLE_MS);
}

async function draw(frame: HTMLIFrameElement, job: SnapJob, ready: Promise<boolean>, painted: Promise<unknown>, appearance: Appearance, native?: NativeSnap): Promise<Snap | null> {
  if (!(await ready)) {
    console.warn(`[feega] Pages canvas: ${job.target} did not finish loading`);
    return null;
  }
  const dress = () => appearance().forEach((message) => tellFrame(frame, message));
  dress();
  let settled = Promise.race([painted, pause(SETTLE_MS)]);
  if (job.state?.way === StateWay.Force) {
    const again = loaded(frame);
    tell(frame, job.state.kind);
    await again;
    settled = pause(SETTLE_MS);
  }
  await settled;
  if (appearance().length > 0) {
    dress();
    await pause(DRESS_SETTLE_MS);
  }
  await calm.rest();
  await calm.rest();
  await trueWidth(frame, job);
  const ask = { scale: job.scale ?? scaleOf(job.device.w), maxHeight: job.maxHeight ?? MAX_SNAP_HEIGHT, state: Boolean(job.state) };
  const browserPicture = Boolean(native) && !job.state;
  const shot = await fullShotOf(frame, { ...ask, sources: job.sources, paths: job.paths, all: job.all, ...(browserPicture ? { bare: true } : {}) });
  if ('reason' in shot) {
    console.warn(`[feega] Pages canvas: could not capture ${job.target}: ${shot.reason}`);
    return null;
  }
  if (job.state?.way === StateWay.Force) {
    tell(frame, DEFAULT_STATE);
  }
  if (job.state?.way === StateWay.Data && !shot.snap.hits) {
    return null;
  }

  const snap = browserPicture ? await withBrowserPicture(native!, frame, job, appearance(), shot.snap, ask) : shot.snap;

  if (!snap) {
    return null;
  }

  return job.branches ? { ...snap, branches: await branchesOfFrame(frame, ask) } : snap;
}

const abandoned = (signal: AbortSignal | undefined) => new Promise<null>((resolve) => signal?.addEventListener('abort', () => resolve(null), { once: true }));


async function withBrowserPicture(native: NativeSnap, frame: HTMLIFrameElement, job: SnapJob, messages: Record<string, unknown>[], bare: Snap, ask: FullShotAsk): Promise<Snap | null> {
  await calm.rest();
  const real = await native({ url: frame.src, width: job.device.w, height: job.device.h, scale: job.scale ?? scaleOf(job.device.w), maxHeight: ask.maxHeight, messages }).catch(() => null);

  if (real) {
    return { ...bare, url: `data:image/png;base64,${real.png}`, height: real.height, capped: real.capped };
  }
  const drawn = await fullShotOf(frame, { ...ask, sources: job.sources, paths: job.paths, all: job.all });

  return 'reason' in drawn ? null : drawn.snap;
}

function capture(base: string, job: SnapJob, appearance: Appearance, native?: NativeSnap, signal?: AbortSignal): Promise<Snap | null> {
  const frame = guarded(document.createElement('iframe'));
  hide(frame, job);
  if (job.state?.way === StateWay.Data) {
    frame.name = `${DATA_PREFIX}${job.state.kind}`;
  }
  const ready = loaded(frame);
  const painted = paintedIn(frame);
  frame.src = urlIn(pageUrlOf(targetOf(job), base), job.context ?? Context.Open);
  document.body.appendChild(frame);

  return Promise.race([draw(frame, job, ready, painted, appearance, native), abandoned(signal)]).finally(() => frame.remove());
}

export function capturer(base: string, appearance: Appearance = () => [], native?: NativeSnap) {
  return (job: SnapJob, signal?: AbortSignal): Promise<Snap | null> => {
    if (job.state?.way !== StateWay.Force) {
      return capture(base, job, appearance, native, signal);
    }
    const turn = forcing.then(() => (signal?.aborted ? null : capture(base, job, appearance, native, signal)));
    forcing = turn.catch(() => null);

    return turn;
  };
}

export async function liveSnap(frame: HTMLIFrameElement, job: SnapJob, appearance: Appearance = () => [], native?: NativeSnap): Promise<Snap | null> {
  await calm.rest();
  const ask = { scale: job.scale ?? scaleOf(job.device.w), maxHeight: MAX_SNAP_HEIGHT, state: Boolean(job.state) };
  const browserPicture = Boolean(native) && !job.state;
  const shot = await fullShotOf(frame, { ...ask, sources: job.sources, paths: job.paths, all: job.all, ...(browserPicture ? { bare: true } : {}) });
  if ('reason' in shot) {
    return null;
  }

  return browserPicture ? withBrowserPicture(native!, frame, job, appearance(), shot.snap, ask) : shot.snap;
}
