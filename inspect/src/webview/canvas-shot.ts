import { BRANCHED, BRANCHES, CAPTURE, CAPTURED, REPLAY, REPLAYED } from '../messages';
import { routeFromFrame } from './external-pages';
import type { ActResult, PageRect, Toggle } from './flow-replay';
import type { BranchSnap, Snap, SnapAnchor } from './canvas-snaps';
import type { Geometry } from './canvas-geometry';

export const SHOT_TIMEOUT_MS = 60000;
export const FULL_SHOT_TIMEOUT_MS = 90000;
export const BRANCHES_TIMEOUT_MS = 120000;
export const REPLAY_TIMEOUT_MS = 8000;

const BRANCH_SETTLE_MS = 350;
const PNG_PREFIX = 'data:image/png;base64,';
const NO_WINDOW = 'the frame has no window';
const NO_ANSWER = 'the page did not answer the capture';

type RawBranch = Omit<BranchSnap, 'url'> & { png: string };

type Answer = { inner?: { selector: string; top: number; left: number }[]; origin?: string; branches?: RawBranch[]; png?: string; height?: number; capped?: boolean; anchors?: SnapAnchor[]; hits?: number; geometry?: Geometry; ok?: boolean; url?: string; error?: string; rect?: PageRect; hit?: PageRect; toggle?: Toggle; scrollY?: number; title?: string; text?: string; elements?: unknown[] };

export type FullShotAsk = { scale: number; maxHeight: number; sources?: string[]; paths?: string[]; bare?: boolean; all?: boolean; state?: boolean };

export type FullShot = { snap: Snap } | { reason: string };

let counter = 0;

const originsHeard = new WeakMap<object, string>();

if (typeof window !== 'undefined') {
  window.addEventListener('message', (event) => event.source && event.origin && originsHeard.set(event.source, event.origin));
}

export const originOfFrame = (frame: HTMLIFrameElement): string | null => (frame.contentWindow ? originsHeard.get(frame.contentWindow) : undefined) ?? (frame.src ? new URL(frame.src).origin : null);

const BLANK_PROTOCOL = 'about:';

export function stillBlank(win: Window): boolean {
  try {
    return win.location.protocol === BLANK_PROTOCOL;
  } catch {
    return false;
  }
}

function ask(frame: HTMLIFrameElement, extra: object, timeoutMs: number, type = CAPTURE, answered = CAPTURED): Promise<Answer | null> {
  const win = frame.contentWindow;
  if (!win || !frame.src) {
    return Promise.resolve(null);
  }
  const id = ++counter;
  const origin = originOfFrame(frame) ?? new URL(frame.src).origin;

  return new Promise((resolve) => {
    const finish = (answer: Answer | null) => (clearTimeout(timer), window.removeEventListener('message', heard), resolve(answer));
    const heard = (event: Event) => {
      const { data, source, origin } = event as MessageEvent;
      if (source === win && data?.type === answered && data.id === id) {
        finish({ ...data, origin });
      }
    };
    const timer = setTimeout(() => finish({ error: NO_ANSWER }), timeoutMs);

    window.addEventListener('message', heard);
    stillBlank(win) || win.postMessage({ type, id, ...extra }, origin);
  });
}

export async function shotOf(frame: HTMLIFrameElement, scale?: number): Promise<string | null> {
  const answer = await ask(frame, scale ? { scale } : {}, SHOT_TIMEOUT_MS);

  return answer?.png ? `${PNG_PREFIX}${answer.png}` : null;
}

export async function fullShotOf(frame: HTMLIFrameElement, { scale, maxHeight, sources, paths, bare, all, state }: FullShotAsk): Promise<FullShot> {
  const answer = await ask(frame, { full: true, scale, maxHeight, sources, paths, bare, all, state }, FULL_SHOT_TIMEOUT_MS);
  if (!answer) {
    return { reason: NO_WINDOW };
  }
  if (answer.png === undefined || (!answer.png && !bare)) {
    return { reason: answer.error ?? 'the page returned no picture' };
  }

  return { snap: { url: `${PNG_PREFIX}${answer.png}`, height: answer.height ?? 0, capped: answer.capped ?? false, anchors: answer.anchors ?? [], hits: answer.hits ?? 0, geometry: answer.geometry } };
}

export async function branchesOfFrame(frame: HTMLIFrameElement, { scale, maxHeight }: FullShotAsk): Promise<BranchSnap[]> {
  const answer = await ask(frame, { scale, maxHeight, settle: BRANCH_SETTLE_MS }, BRANCHES_TIMEOUT_MS, BRANCHES, BRANCHED);

  return (answer?.branches ?? []).map(({ png, ...rest }) => ({ ...rest, url: `${PNG_PREFIX}${png}` }));
}

export async function replayOnFrame(frame: HTMLIFrameElement, step: object, timeoutMs = REPLAY_TIMEOUT_MS): Promise<ActResult> {
  const answer = await ask(frame, { step }, timeoutMs, REPLAY, REPLAYED);
  if (answer === null) {
    return { ok: false, error: NO_WINDOW };
  }

  return { ok: answer.ok !== false, ...(answer.error ? { error: answer.error } : {}), ...(answer.url ? { url: answer.origin ? routeFromFrame(answer.origin, answer.url) : answer.url } : {}), ...(answer.rect ? { rect: answer.rect } : {}), ...(answer.hit ? { hit: answer.hit } : {}), ...(answer.toggle ? { toggle: answer.toggle } : {}), ...(answer.scrollY === undefined ? {} : { scrollY: answer.scrollY }), ...(answer.inner ? { inner: answer.inner } : {}), ...(answer.elements ? { elements: answer.elements, title: answer.title ?? '', text: answer.text ?? '' } : {}) };
}
