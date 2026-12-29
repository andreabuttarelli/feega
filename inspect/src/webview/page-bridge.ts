import type { Gesture, StepKind, StepRect, Viewport } from '../host/flow-record';
import type { PathStep } from './branch-path';
import type { PropControl, Variant } from './prop-controls';
import { stillBlank } from './canvas-shot';
import { TreeFollower } from './tree-patch';
import { frameIsExternal, routeFromFrame } from './external-pages';
import type { ElementState } from '@feega/live-edit/element-state';
import type { Apply } from '@feega/live-edit/themes';
import { HEAD, HEAD_RESULT, BRIDGE_READY, CAPTURE, CAPTURED, INSPECT, INSPECT_RESULT, KEY, LINKS, OPEN_EXTERNAL, EXTERNAL_LINK, OPEN_PATH, RECORD, STEP, STEP_QUIET, LOCAL_ORIGIN, LOCATION, MODE, PREVIEW, PREVIEW_CLEAR, PREVIEW_CLEAR_ALL, PREVIEW_SETTLE, PREVIEW_SETTLED, SCROLL, SCROLLED, REVEAL, ROOM, FOCUS, FOCUS_CANVAS, FOCUS_ZOOM, FOCUS_ZOOMED, FOCUSED, MOUNT_PROPS, MOUNT_STATUS, HIDE, PALETTE, PALETTE_RESULT, type Palette, TREE, TREE_PATCH, TREE_RESULT, type LayerNode, TEXT_CANCEL, TEXT_DONE, TEXT_EDIT, TEXT_END, SET_COOKIE, PAGE_STATE, TEXT_REMOVE, TEXT_RESTORE, TEXT_SLASH, TRACK, TRACKED, LEAVE, FORCE, THEME, TOKEN, TOKEN_SETTLE, MOTION_READ, MOTION_STATE, MOTION_SEEK, MOTION_PLAY, MOTION_REPLAY, MOTION_CATCH, MOTION_EASE, MOTION_HOVER, type MotionState, type Slot, Mode, type Move, type Pick, type Source } from '../messages';

export enum FocusMode {
  Mount = 'mount',
  Snapshot = 'snapshot'
}

export type CanvasSurface = { base: string; dot: string };

export type ZoomRequest = { mode: 'fit' } | { mode: 'set' | 'by'; value: number };

export type MountStatus = { status: 'ready' | 'error'; reason?: string; controls: PropControl[] | null; props: Record<string, unknown> };

type Inspected = { source: Source; component: Source | null; html: string; rect: Pick['rect']; styles: Record<string, string>; inherited?: Record<string, string>; classes: string; rem: number; viewport: number; ownText: boolean; inlineText: boolean; elements: number; name: string; parentWidth: number; instances: number; instanceIndex: number; usage: Pick['usage']; classCount: number; ancestors: Pick['ancestors']; inner?: string; rendered?: string; page?: Pick['page']; attributes?: Pick['attributes']; variables?: Pick['variables']; states?: string[] };

export const CAPTURE_TIMEOUT_MS = 10000;
export const INSPECT_TIMEOUT_MS = 10000;

const TAG = /^<([a-zA-Z][\w-]*)/;
const SOURCE_ATTR = 'data-feega-src';
const PAGE_SELECTORS: Record<string, string> = { '(page):0:0': 'body', '(html):0:0': 'html' };
export const selectorOf = (source: Source) => PAGE_SELECTORS[sourceText(source)] ?? `[${SOURCE_ATTR}="${sourceText(source)}"]`;

function httpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !URL.canParse(value)) {
    return null;
  }
  const url = new URL(value);

  return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
}

export const pickOf = (r: Inspected | null): Pick | null =>
  r ? { source: r.source, component: r.component, tag: r.html.match(TAG)?.[1] ?? '', rect: r.rect, styles: r.styles, inherited: r.inherited, classes: r.classes, rem: r.rem, viewport: r.viewport, ownText: r.ownText, inlineText: r.inlineText, elements: r.elements, name: r.name, parentWidth: r.parentWidth, instances: r.instances, instanceIndex: r.instanceIndex, usage: r.usage, classCount: r.classCount, ancestors: r.ancestors, inner: r.inner, rendered: r.rendered, page: r.page, attributes: r.attributes, variables: r.variables, states: r.states, markup: r.html.startsWith('<svg') ? r.html : undefined } : null;

export const sourceText = (s: Source) => `${s.file}:${s.line}:${s.col}`;

export type StepEvent = { kind: StepKind; text: string; src: string | null; rect: StepRect | null; url: string; value?: string; link?: true; nth?: number; gesture?: Gesture };

export type PageEvents = {
  ready: (path: string, restored: boolean) => void;
  adopted: (path: string) => void;
  moved: (path: string) => void;
  links: (paths: string[]) => void;
  step?: (step: StepEvent) => void;
  stepQuiet?: (url: string, viewport: Viewport, scroll?: number) => void;
  scrolled: (y: number) => void;
  tree: (tree: LayerNode[]) => void;
  head?: (head: Record<string, string>) => void;
  palette: (palette: Palette) => void;
  settled: (source: string, unapplied: string[]) => void;
  text: (source: string, text: string, was: string, next?: boolean) => void;
  textEnded: () => void;
  slash?: (source: string) => void;
  removed?: (source: string) => void;
  tracked: (slot: string, rect: Pick['rect'] | null) => void;
  focused: (count: number, mode: FocusMode, reason?: string, detail?: string, dark?: boolean) => void;
  zoomed: (zoom: number) => void;
  mounted: (status: MountStatus) => void;
  focusReady: () => void;
  motion: (state: MotionState) => void;
  openExternal?: (url: string) => void;
  externalLink?: (url: string) => void;
};

enum Target {
  Page,
  Focus
}

export enum Hearing {
  Anyone,
  ActiveFrameOnly
}

enum Reach {
  Active,
  Every
}

export function pageBridge(frame: () => HTMLIFrameElement | null, on: PageEvents, hearing = Hearing.Anyone, siblings: () => HTMLIFrameElement[] = () => []) {
  const waiting = new Map<number, (pick: Pick | null) => void>();
  const drawing = new Map<number, (png: string | null) => void>();
  let next = 0;
  let inFocus = false;
  let lang = '';
  let heardFrom: string | null = null;
  const originsOf = new WeakMap<object, string>();
  const followers = new WeakMap<object, { page: TreeFollower; focus: TreeFollower }>();
  const followerOf = (source: MessageEventSource | null, focus: boolean) => {
    const key = (source ?? window) as object;
    followers.set(key, followers.get(key) ?? { page: new TreeFollower(), focus: new TreeFollower() });
    const pair = followers.get(key)!;

    return focus ? pair.focus : pair.page;
  };
  const remembered = new Map<string, Record<string, unknown>>();

  const onMessage = (event: MessageEvent) => {
    if (!LOCAL_ORIGIN.test(event.origin) && event.origin !== location.origin) {
      return;
    }
    if (event.source) {
      originsOf.set(event.source, event.origin);
    }
    if (event.data?.type === BRIDGE_READY && siblings().some((other) => other.contentWindow === event.source)) {
      remembered.forEach((message) => (event.source as Window).postMessage(message, event.origin));
      return;
    }
    const mine = frame()?.contentWindow;
    const fromPage = (mine && event.source === mine) || siblings().some((other) => other.contentWindow === event.source);
    if (event.data?.type === EXTERNAL_LINK && fromPage) {
      const safe = httpUrl(event.data.url);
      if (safe) {
        on.externalLink?.(safe);
      }
      return;
    }
    if (event.data?.type === KEY && (fromPage || (!mine && hearing === Hearing.Anyone))) {
      const { key, code, shiftKey, metaKey, ctrlKey } = event.data;
      window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key, code, shiftKey, metaKey, ctrlKey }));
      return;
    }
    if (!mine && hearing === Hearing.ActiveFrameOnly) {
      return;
    }
    if (mine && event.source && event.source !== mine) {
      return;
    }
    const data = event.data;
    if (mine && event.source === mine) {
      heardFrom = event.origin;
    }
    if (data?.type === BRIDGE_READY) {
      lang = data.lang ?? lang;
      data.focus ? on.focusReady() : on.ready(routeFromFrame(event.origin, data.path ?? '/'), Boolean(data.restored));
      return;
    }
    if (data?.type === OPEN_EXTERNAL) {
      const url = httpUrl(data.url);
      if (url) {
        on.openExternal?.(url);
      }
      return;
    }
    if (data?.type === MOTION_STATE) {
      on.motion({ animations: data.animations ?? [], time: data.time ?? 0, playing: Boolean(data.playing) });
      return;
    }
    if (data?.type === FOCUSED) {
      on.focused(data.count, data.mode ?? FocusMode.Snapshot, data.reason, data.detail, data.dark);
      return;
    }
    if (data?.type === FOCUS_ZOOMED) {
      on.zoomed(data.zoom);
      return;
    }
    if (data?.type === MOUNT_STATUS) {
      on.mounted({ status: data.status, reason: data.reason, controls: data.controls ?? null, props: data.props ?? {} });
      return;
    }
    if (Boolean(data?.focus) !== inFocus) {
      return;
    }
    if (data?.type === PALETTE_RESULT) {
      on.palette({ document: data.document, tokens: data.tokens, fonts: data.fonts, missing: data.missing ?? [], faces: data.faces ?? [] });
      return;
    }
    if (data?.type === HEAD_RESULT) {
      on.head?.(data.head);
      return;
    }
    if (data?.type === TREE_RESULT) {
      followerOf(event.source, Boolean(data.focus)).full(data.tree, data.seq ?? 0);
      on.tree(data.tree);
      return;
    }
    if (data?.type === TREE_PATCH) {
      const tree = followerOf(event.source, Boolean(data.focus)).patch(data.ops, data.seq);
      tree ? on.tree(tree) : send({ type: TREE });
      return;
    }
    if (data?.type === SCROLLED) {
      on.scrolled(typeof data.y === 'number' ? data.y : 0);
      return;
    }
    if (data?.type === LOCATION) {
      on.moved(routeFromFrame(event.origin, data.path));
      return;
    }
    if (data?.type === STEP) {
      on.step?.({ ...data.step, url: routeFromFrame(event.origin, data.step.url) });
      return;
    }
    if (data?.type === STEP_QUIET) {
      on.stepQuiet?.(routeFromFrame(event.origin, data.url), data.viewport, data.scroll);
      return;
    }
    if (data?.type === LINKS) {
      on.links(frameIsExternal(event.origin) ? [] : (data.paths ?? []));
      return;
    }
    if (data?.type === PREVIEW_SETTLED) {
      on.settled(data.source, data.unapplied);
      return;
    }
    if (data?.type === TRACKED) {
      on.tracked(data.slot, data.rect ?? null);
      return;
    }
    if (data?.type === TEXT_DONE) {
      on.text(data.source, data.text, data.was, data.next === true);
      return;
    }
    if (data?.type === TEXT_SLASH) {
      on.slash?.(data.source);
      return;
    }
    if (data?.type === TEXT_REMOVE) {
      on.removed?.(data.source);
      return;
    }
    if (data?.type === TEXT_CANCEL) {
      on.textEnded();
      return;
    }
    if (data?.type === CAPTURED) {
      drawing.get(data.id)?.(data.png ?? null);
      drawing.delete(data.id);
      return;
    }
    if (event.data?.type !== INSPECT_RESULT) {
      return;
    }
    lang = event.data.lang ?? lang;
    waiting.get(event.data.id)?.(pickOf(event.data.result));
    waiting.delete(event.data.id);
  };

  window.addEventListener('message', onMessage);

  function deliver(target: HTMLIFrameElement | null, message: Record<string, unknown>) {
    const heard = target?.contentWindow ? originsOf.get(target.contentWindow) : undefined;
    const origin = (target === frame() ? heardFrom : null) ?? heard ?? (target?.src ? new URL(target.src).origin : null);
    if (target?.contentWindow && origin && !stillBlank(target.contentWindow)) {
      target.contentWindow.postMessage(message, origin);
    }
  }

  function send(message: Record<string, unknown>, to: Target = inFocus ? Target.Focus : Target.Page, reach = Reach.Active) {
    deliver(frame(), to === Target.Focus ? { ...message, focus: true } : message);
    if (reach === Reach.Every) {
      siblings().filter((other) => other !== frame()).forEach((other) => deliver(other, message));
    }
  }

  function sticky(message: Record<string, unknown>, to?: Target) {
    remembered.set(String(message.type), message);
    send(message, to, Reach.Every);
  }

  function inspect(query: { x: number; y: number } | { selector: string; index?: number } | { from: string; move: Move }): Promise<Pick | null> {
    const id = ++next;

    return new Promise((resolve) => {
      const timer = setTimeout(() => (waiting.delete(id), resolve(null)), INSPECT_TIMEOUT_MS);
      waiting.set(id, (pick) => (clearTimeout(timer), resolve(pick)));
      send({ type: INSPECT, id, ...query });
    });
  }

  function capture(source: Source | null, index = 0, shape: { selector?: string; fit?: { width: number; height: number }; limit?: number } = {}): Promise<string | null> {
    const id = ++next;

    return new Promise((resolve) => {
      const timer = setTimeout(() => (drawing.delete(id), resolve(null)), CAPTURE_TIMEOUT_MS);
      drawing.set(id, (png) => (clearTimeout(timer), resolve(png)));
      send({ type: CAPTURE, id, selector: shape.selector ?? (source ? selectorOf(source) : undefined), index, fit: shape.fit, limit: shape.limit });
    });
  }

  function dispose() {
    window.removeEventListener('message', onMessage);
    waiting.forEach((resolve) => resolve(null));
    waiting.clear();
    drawing.forEach((resolve) => resolve(null));
    drawing.clear();
  }

  return {
    capture,
    dispose,
    appearance: () => [...remembered.values()].filter((message) => message.type !== ROOM),
    adopt: (target: HTMLIFrameElement) => {
      const where = new URL(target.dataset.url ?? target.src);
      heardFrom = where.origin;
      on.adopted(routeFromFrame(where.origin, where.pathname + where.search));
    },
    at: (x: number, y: number) => inspect({ x, y }),
    move: (from: Source, move: Move) => inspect({ from: sourceText(from), move }),
    find: (selector: string, index = 0) => inspect({ selector, index }),
    again: (source: Source, index?: number) => inspect({ selector: selectorOf(source), index }),
    preview: (source: Source, style: Record<string, string>, inner?: string, state?: ElementState) => send({ type: PREVIEW, source: sourceText(source), inner, style, state }, undefined, Reach.Every),
    previewActive: (source: Source, style: Record<string, string>, inner?: string, state?: ElementState) => send({ type: PREVIEW, source: sourceText(source), inner, style, state }, undefined, Reach.Active),
    previewText: (source: Source, text: string) => send({ type: PREVIEW, source: sourceText(source), text }),
    previewSrc: (source: Source, src: string) => send({ type: PREVIEW, source: sourceText(source), src }),
    clear: (source: Source, state?: ElementState) => send({ type: PREVIEW_CLEAR, source: sourceText(source), state }, undefined, Reach.Every),
    clearAll: () => send({ type: PREVIEW_CLEAR_ALL }, undefined, Reach.Every),
    token: (name: string, value: string | null) => send({ type: TOKEN, name, value }),
    settleToken: (name: string, value: string) => send({ type: TOKEN_SETTLE, name, value }),
    settle: (source: Source, state?: ElementState) => send({ type: PREVIEW_SETTLE, source: sourceText(source), state }, undefined, Reach.Every),
    force: (source: Source | null, state: ElementState) => send({ type: FORCE, source: source ? sourceText(source) : '', state }),
    theme: (themes: Apply[], active: Apply[]) => sticky({ type: THEME, themes, active: active[0] ?? null, also: active.slice(1) }),
    tree: () => send({ type: TREE }),
    head: () => send({ type: HEAD }),
    record: (on: boolean) => send({ type: RECORD, on, gestures: true }, Target.Page),
    openPath: (steps: PathStep[]) => send({ type: OPEN_PATH, steps: steps.map(({ act, ...rest }) => ({ ...rest, kind: act })) }, Target.Page),
    palette: () => send({ type: PALETTE }),
    hide: (source: Source, hidden: boolean) => send({ type: HIDE, source: sourceText(source), hidden }),
    mode: (mode: Mode) => sticky({ type: MODE, mode: mode === Mode.Interact ? Mode.Navigate : mode }),
    reveal: (source: Source, index = 0) => send({ type: REVEAL, source: sourceText(source), index }),
    focus: (source: Source | null, shown = true, index?: number, alone?: boolean) => send({ type: FOCUS, source: source ? sourceText(source) : null, shown, index, alone }, Target.Page),
    canvas: (scheme: string | null, transparent: boolean, surface: CanvasSurface) => sticky({ type: FOCUS_CANVAS, scheme, transparent, ...surface }, Target.Page),
    zoom: (request: ZoomRequest) => send({ type: FOCUS_ZOOM, ...request }, Target.Page),
    mountProps: (props: Record<string, unknown>, variants: Variant[] | null) => send({ type: MOUNT_PROPS, props, variants }, Target.Focus),
    useFocus: (on: boolean) => (inFocus = on),
    scroll: (dx: number, dy: number) => send({ type: SCROLL, dx, dy }),
    room: (px: number) => sticky({ type: ROOM, px }, Target.Page),
    leave: () => send({ type: LEAVE }),
    track: (slot: string, source: Source | null, index = 0) => send({ type: TRACK, slot, source: source ? sourceText(source) : null, index }),
    motionRead: (source?: string | null) => send({ type: MOTION_READ, source }, Target.Page),
    motionSeek: (time: number) => send({ type: MOTION_SEEK, time }, Target.Page),
    motionPlay: (playing: boolean) => send({ type: MOTION_PLAY, playing }, Target.Page),
    motionCatch: (source: string | null) => send({ type: MOTION_CATCH, source }, Target.Page),
    motionEase: (id: string, offset: number | null, easing: string) => send({ type: MOTION_EASE, id, offset, easing }, Target.Page),
    motionReplay: () => send({ type: MOTION_REPLAY }, Target.Page),
    motionHover: (source: string) => send({ type: MOTION_HOVER, source }, Target.Page),
    lang: () => lang,
    setCookie: (name: string, value: string) => send({ type: SET_COOKIE, name, value }, Target.Page),
    pageState: (state: string) => send({ type: PAGE_STATE, state }, Target.Page),
    restoreText: (source: string) => send({ type: TEXT_RESTORE, source }),
    editText: (x: number, y: number, blocks = false) => send({ type: TEXT_EDIT, x, y, blocks }),
    endText: () => send({ type: TEXT_END }),
    editBlock: (source: Source) => send({ type: TEXT_EDIT, selector: selectorOf(source), blocks: true, select: true })
  };
}
