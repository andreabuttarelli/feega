import { PAGE_STATE, PAINTED } from '../messages';
import { branchesOfFrame, fullShotOf } from './canvas-shot';
import { NOT_FOUND_ROUTE } from './page-states';
import { pageUrlOf } from './app-address';
import { StateWay, type Snap, type SnapJob } from './canvas-snaps';
import { Context, urlIn } from './flow-context';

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

<<<<<<< HEAD
const paintedIn = (frame: HTMLIFrameElement) =>
  new Promise<void>((resolve) => {
    const done = () => (clearTimeout(timer), window.removeEventListener('message', heard), resolve());
    const heard = (event: MessageEvent) => event.source === frame.contentWindow && event.data?.type === PAINTED && done();
    const timer = setTimeout(done, LOAD_TIMEOUT_MS);
    window.addEventListener('message', heard);
  });
=======
export type Appearance = () => Record<string, unknown>[];
>>>>>>> 8ae1ae00d (Apply theme and previews to every device frame)

const DEFAULT_STATE = 'default';
export const DATA_PREFIX = 'feega-data:';

let forcing: Promise<unknown> = Promise.resolve();

const targetOf = (job: SnapJob) => (job.state?.way === StateWay.Visit ? NOT_FOUND_ROUTE : job.target);

const tell = (frame: HTMLIFrameElement, state: string) => frame.contentWindow?.postMessage({ type: PAGE_STATE, state }, new URL(frame.src).origin);

<<<<<<< HEAD
async function draw(frame: HTMLIFrameElement, job: SnapJob, ready: Promise<boolean>, painted: Promise<unknown>): Promise<Snap | null> {
=======
async function draw(frame: HTMLIFrameElement, job: SnapJob, ready: Promise<boolean>, appearance: Appearance): Promise<Snap | null> {
>>>>>>> 8ae1ae00d (Apply theme and previews to every device frame)
  if (!(await ready)) {
    console.warn(`[feega] Pages canvas: ${job.target} did not finish loading`);
    return null;
  }
<<<<<<< HEAD
  let settled = Promise.race([painted, pause(SETTLE_MS)]);
=======
  const dress = () => appearance().forEach((message) => frame.contentWindow?.postMessage(message, new URL(frame.src).origin));
  dress();
>>>>>>> 8ae1ae00d (Apply theme and previews to every device frame)
  if (job.state?.way === StateWay.Force) {
    const again = loaded(frame);
    tell(frame, job.state.kind);
    await again;
    settled = pause(SETTLE_MS);
  }
<<<<<<< HEAD
  await settled;
=======
  await pause(SETTLE_MS / 2);
  dress();
  await pause(SETTLE_MS / 2);
>>>>>>> 8ae1ae00d (Apply theme and previews to every device frame)
  const ask = { scale: scaleOf(job.device.w), maxHeight: MAX_SNAP_HEIGHT };
  const shot = await fullShotOf(frame, { ...ask, sources: job.sources, paths: job.paths });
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

  return job.branches ? { ...shot.snap, branches: await branchesOfFrame(frame, ask) } : shot.snap;
}

function capture(base: string, job: SnapJob, appearance: Appearance): Promise<Snap | null> {
  const frame = document.createElement('iframe');
  hide(frame, job);
  if (job.state?.way === StateWay.Data) {
    frame.name = `${DATA_PREFIX}${job.state.kind}`;
  }
  const ready = loaded(frame);
  const painted = paintedIn(frame);
  frame.src = urlIn(pageUrlOf(targetOf(job), base), job.context ?? Context.Open);
  document.body.appendChild(frame);

<<<<<<< HEAD
  return draw(frame, job, ready, painted).finally(() => frame.remove());
=======
  return draw(frame, job, ready, appearance).finally(() => frame.remove());
>>>>>>> 8ae1ae00d (Apply theme and previews to every device frame)
}

export function capturer(base: string, appearance: Appearance = () => []) {
  return (job: SnapJob): Promise<Snap | null> => {
    if (job.state?.way !== StateWay.Force) {
      return capture(base, job, appearance);
    }
    const turn = forcing.then(() => capture(base, job, appearance));
    forcing = turn.catch(() => null);

    return turn;
  };
}

export async function liveSnap(frame: HTMLIFrameElement, job: SnapJob): Promise<Snap | null> {
  const shot = await fullShotOf(frame, { scale: scaleOf(job.device.w), maxHeight: MAX_SNAP_HEIGHT, sources: job.sources, paths: job.paths });

  return 'reason' in shot ? null : shot.snap;
}
