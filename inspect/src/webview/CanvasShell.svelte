<script lang="ts" generics="F extends Placed">
  import { canvasFrame } from '../page-effects';
  import Maximize from '@lucide/svelte/icons/maximize';
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  import type { Snippet } from 'svelte';
  import type { Bounds } from './canvas-layout';
  import { calm } from './calm';
  import { pictureLane } from './picture-lane';
  import { reportsTarget } from './page-view';
  import { isInternalRoute } from './flows';
  import { LIVE_CAP, gapToCentre, liveSet, mayBeLive, touches } from './canvas-live';
  import { frameBatch } from './frame-batch';
  import { Zooming, labelMetrics, steppedZoom, tagScale } from './canvas-labels';
  import { Freezing, LOAD_TIMEOUT_MS, MAX_LOADING, PAINT_FALLBACK_MS, POOL_CAP, SETTLE_MS, keyOfWindow, needsQuiet, planPool, settler, whenQuiet } from './canvas-pool';
  import { CardState, statusOf, type MountStatus } from './canvas-card';
  import { originOfFrame, replayOnFrame, shotOf, stillBlank } from './canvas-shot';
  import { needsRetake, sharpScaleOf, type Shot } from './board-sharp';
  import { LOCATE_IN_VIEW, LOCATE_SELECTOR } from './swarm-replay';
  import { desktopShell, frameName, toHost } from './host';
  import { zoomHold } from './zoom-hold';
  import { BRIDGE_READY, FREEZE, HEIGHT_ASK, HOLD, INPUT, INPUT_EVENT, INPUT_ON, LOCATION, NAVIGATE, NAVIGATED, PAGE_HEIGHT, PAINTED, PREFETCH, REST, SCROLL_KEY, THAW, ToHost } from '../messages';
  import { Opening, openingOf, pathOf } from './frame-opening';
  import { PATIENCE_MS, Reveal, revealOf, type Geometry } from './canvas-geometry';
  import { BUDGET, nextBudget, type Sample } from './canvas-budget';
  import { TICK_MS, meter } from './canvas-meter';
  import type { Hit } from './canvas-open';
  import type { Placed } from './canvas-live';
  import { SWARM_GLIDE_MS, cameraFor, trackView } from './swarm-camera';
  import { CanvasKey, actualView, canvasKeyOf, easeInOut, easeOut, fitView, glideView, heldStill, isTyping, panBy, percentOf, revealView, stepView, WORKABLE_ZOOM, wheelOf, zoomAround, ZoomControls, type CanvasView, type Insets, type Point, type Viewport } from './canvas-view';
  import { escapeHeldByLayer } from './escape-layer';
  import { Crossing, ScrollPhase, Wheel, isCrossing, isScrollKey, replayOn, type PageInput } from './page-input';
  import AgentFlash, { type CanvasFlash } from './AgentFlash.svelte';
  import type { DrawingPage } from './in-page';
  import { showsAny } from './place-cameras';
  import { pinching } from './canvas-pinch';
  import { guardTouch, panStartsOn } from './canvas-touch';
  import { flickStep, velocityOf, type Sample as FlickSample, type Speed } from './canvas-flick';
  import { onDestroy, onMount, untrack } from 'svelte';
  import { camera } from './camera-policy.svelte';

  type Snapshot = { url: string; capped: boolean; geometry?: Geometry };

  type Props = {
    flash?: CanvasFlash | null;
    page?: DrawingPage | null;
    onglide?: (gliding: boolean) => void;
    frames: F[];
    bounds: Bounds;
    startBounds?: Bounds;
    label: string;
    testid: string;
    minLiveWidth?: number;
    frameLabel: (frame: F) => string;
    titleRow?: Snippet<[F]>;
    srcOf?: (frame: F) => string | null;
    slotOf?: (frame: F) => string;
    nameOf?: (frame: F) => string | undefined;
    holdBack?: (frame: F) => boolean;
    hitOf: (frame: F) => Hit;
    onopen: (frame: F, event: MouseEvent) => void;
    onmenu?: (frame: F, event: MouseEvent) => void;
    onclose: () => void;
    stale?: { keys: string[] } | null;
    snug?: boolean;
    liveCap?: number;
    rests?: ((key: string) => boolean) | null;
    moves?: (key: string) => boolean;
    maxLoading?: number;
    freezing?: Freezing;
    pinned?: string[];
    liveOnly?: string[] | null;
    scrollInside?: ((dx: number, dy: number) => void) | null;
    native?: string | null;
    still?: CanvasView | null;
    stowed?: boolean;
    onarea?: (w: number, h: number) => void;
    adaptive?: boolean;
    sampler?: () => Sample;
    tickMs?: number;
    frameBadge?: (frame: F) => string | null;
    frameLabels?: 'always' | 'hover';
    onstatus?: (key: string, status: MountStatus) => void;
    reload?: Record<string, number>;
    generation?: number;
    warm?: string | null;
    snapshots?: Record<string, Snapshot>;
    unrendered?: string[];
    refreshing?: string[];
    startView?: CanvasView | null;
    insets?: Insets;
    keeps?: ((view: CanvasView, viewport: Viewport) => boolean) | null;
    onwander?: (path: string) => void;
    onview?: (view: CanvasView, viewport: Viewport, touched: boolean) => void;
    onmoving?: (moving: boolean, settled: CanvasView, viewport: Viewport) => void;
    world?: Snippet;
    overlay?: Snippet;
    hud?: Snippet;
    bar?: Snippet;
    zoomControls?: ZoomControls;
    zoombar?: boolean;
    panMode?: boolean;
    interactive?: boolean;
    onempty?: (event: PointerEvent) => void;
    editing?: string | null;
    onhover?: (frame: F | null) => void;
    onaim?: (frame: F, event: PointerEvent) => void;
    onlabeldown?: (frame: F, event: PointerEvent) => void;
    labelRoom?: ((frame: F) => number | null) | null;
    ondblopen?: (frame: F, event: MouseEvent) => void;
    onuser?: () => void;
    onpaint?: (key: string, frame: HTMLIFrameElement, geometry: Geometry) => void;
    onshot?: (key: string, picture: string) => void;
    ondrawn?: (all: boolean) => void;
    onheight?: (key: string, height: number, path?: string) => void;
    onpress?: (frame: F, event: PointerEvent) => void;
    claims?: () => boolean;
    card: Snippet<[F, CardState, string]>;
  };

  let { stowed = false, zoombar = true, flash = null, page = null, onglide = () => undefined, frames, bounds, startBounds, label, testid, moves = () => false, minLiveWidth = 0, frameLabel, titleRow, srcOf = () => null, slotOf = (frame) => frame.key, nameOf = () => undefined, holdBack = () => false, hitOf, onopen, onmenu, onclose, stale = null, snug = false, liveCap = LIVE_CAP, rests = null, maxLoading = MAX_LOADING, freezing = Freezing.AfterPaint, pinned = [], liveOnly = null, scrollInside = null, native = null, still = null, adaptive = false, sampler, tickMs = TICK_MS, frameBadge, frameLabels = 'always', onstatus, reload = {}, generation = 0, warm = null, snapshots, unrendered = [], refreshing = [], startView = null, insets = undefined, keeps = null, onview, onwander, onmoving = () => undefined, world, overlay, hud, bar, zoomControls = ZoomControls.Shown, interactive = false, panMode = false, onempty, onarea = () => undefined, editing = null, onhover, onaim, onlabeldown, labelRoom = null, ondblopen, onuser = () => undefined, onpaint = () => undefined, onshot = () => undefined, ondrawn = () => undefined, onheight = () => undefined, onpress, claims = () => false, card }: Props = $props();

  const MIDDLE_BUTTON = 1;
  const PRIMARY_BUTTON = 0;
  const PAN_THRESHOLD_PX = 4;
  const SPACE_CODE = 'Space';
  const FIRST_SHOT_DELAY_MS = 800;
  const RECAPTURE_DELAY_MS = 1200;
  const FREEZE_DELAY_MS = 1500;
  const NAVIGATE_WAIT_MS = 4000;
  const VIEW_SETTLE_MS = 60;
  const CORNERS = ['tl', 'tr', 'bl', 'br'];

  let root = $state<HTMLElement | null>(null);
  let rootRect: DOMRect | null = null;
  const readRootRect = () => (rootRect = root ? root.getBoundingClientRect() : null);
  let viewport = $state({ w: 0, h: 0 });
  let view = $state.raw<CanvasView>(untrack(() => startView) ?? { scale: 1, x: 0, y: 0 });
  let touched = $state(untrack(() => startView) !== null);
  let fitted = false;
  let failed = $state<string[]>([]);
  let reasons = $state<Record<string, string>>({});
  let unanswered = $state<string[]>([]);
  let held = $state(false);
  let panning = $state(false);
  let shots = $state<Record<string, string>>({});
  let retiring = $state<string[]>([]);
  let settledView = $state.raw<CanvasView>({ scale: 1, x: 0, y: 0 });
  let budget = $state(BUDGET.wave);
  let lastSample = $state<Sample | null>(null);
  const cap = $derived(adaptive ? budget : liveCap);
  const debug = typeof localStorage?.getItem === 'function' && localStorage.getItem('feega.debug') === '1';
  let live = $state<string[]>([]);
  let pool = $state<string[]>([]);
  let loaded = $state(new Set<string>());
  let ready = $state(new Set<string>());
  let mountedFine = $state(new Set<string>());
  const painted: Record<string, Geometry> = {};
  const paintedAt: Record<string, number> = {};
  const frameEls: Record<string, HTMLIFrameElement | undefined> = {};
  const bridged = new Set<string>();
  const navigating: Record<string, { id: number; path: string; timer: ReturnType<typeof setTimeout> }> = {};
  let homes = $state<Record<string, { src: string; drawn: string; natural: string }>>({});
  let retries = $state<Record<string, number>>({});
  let slotted: Record<string, string> = {};
  let navigations = 0;

  const stateOf = (key: string) => (cannotRender(key) ? CardState.Failed : mounted.has(key) ? CardState.Loading : unanswered.includes(key) ? CardState.Unanswered : CardState.Waiting);

  const imageOf = (key: string) => (snapshots ? snapshots[key]?.url : shots[key]);
  const trusted = (key: string) => imageOf(key) !== undefined && !refreshing.includes(key);
  const liveShown = (frame: F) => live.includes(frame.key) && ready.has(frame.key) && !holdBack(frame);
  const revalidating = (frame: F) => refreshing.includes(frame.key) && !liveShown(frame);
  const cannotRender = (key: string) => failed.includes(key) || unrendered.includes(key);
  const naturalOf = (key: string, src: string | null) => `${generation}|${reload[key] ?? 0}|${retries[key] ?? 0}|${src}`;
  const homeOf = (frame: F) => (homes[frame.key]?.natural === naturalOf(frame.key, srcOf(frame)) ? homes[frame.key] : null);
  const drawnOf = (frame: F) => homeOf(frame)?.drawn ?? naturalOf(frame.key, srcOf(frame));
  const srcAttrOf = (frame: F) => homeOf(frame)?.src ?? srcOf(frame);
  const mounted = $derived(new Set([...pool, ...retiring].filter((key) => !failed.includes(key))));
  const settle = settler(() => (settledView = view), SETTLE_MS);

  const GLIDE_MS = 450;
  let before: { view: CanvasView; touched: boolean } | null = null;
  let glide = 0;
  let fitTimer: ReturnType<typeof setTimeout> | undefined;

  function glideTo(goal: CanvasView, ms = GLIDE_MS, curve = easeOut) {
    cancelAnimationFrame(glide);
    const from = view;
    const start = performance.now();
    const step = (now: number) => {
      const t = (now - start) / ms;
      view = glideView(from, goal, t, curve);
      if (t < 1) {
        glide = requestAnimationFrame(step);
      }
    };
    glide = requestAnimationFrame(step);
  }

  export async function locate(selector: string): Promise<{ key: string; rect: { x: number; y: number; w: number; h: number } } | null> {
    for (const [key, el] of Object.entries(frameEls)) {
      const rect = el ? (await replayOnFrame(el, LOCATE_IN_VIEW(selector))).rect : undefined;
      if (rect) {
        return { key, rect };
      }
    }

    return null;
  }

  export async function whereIs(selector: string, keyPrefix: string): Promise<{ key: string; rect: { x: number; y: number; w: number; h: number } } | null> {
    for (const [key, el] of Object.entries(frameEls)) {
      const rect = el && key.startsWith(keyPrefix) ? (await replayOnFrame(el, LOCATE_SELECTOR(selector))).rect : undefined;
      if (rect) {
        return { key, rect };
      }
    }

    return null;
  }

  export const pictured = (key: string): boolean => imageOf(key) !== undefined;

  export const topOf = (worldY: number): number => view.y + worldY * view.scale;

  export function seed(key: string, picture: string) {
    shots[key] ??= picture;
  }

  export function zoomStep(direction: 1 | -1) {
    step(direction);
  }

  export function claim() {
    touched = true;
  }

  export function remember() {
    before ??= { view, touched };
  }

  export function settleNow(): boolean {
    const moved = nudge.flush();
    onview?.(view, viewport, touched);

    return moved;
  }

  const unmeasured = () => viewport.w === 0 || viewport.h === 0;

  export function focusOn(target: Bounds) {
    if (unmeasured()) {
      return;
    }
    touched = true;
    glideTo(fitView(target, viewport, insets));
  }

  export function revealOn(target: Bounds) {
    const goal = revealView(view, viewport, target, insets, WORKABLE_ZOOM);
    if (goal === view) {
      return;
    }
    touched = true;
    glideTo(goal);
  }

  export const cameraNow = (): CanvasView => view;

  export function glideBack(kept: CanvasView) {
    touched = true;
    glideTo(kept);
  }

  export function wholeInView(box: Bounds): boolean {
    const left = view.x + box.x * view.scale;
    const top = view.y + box.y * view.scale;

    return !unmeasured() && left >= 0 && top >= 0 && left + box.width * view.scale <= viewport.w && top + box.height * view.scale <= viewport.h;
  }

  export async function scrollCard(key: string, by: number) {
    const el = frameEls[key];
    el && (await replayOnFrame(el, { kind: 'scroll', src: null, by }));
  }

  export function glideBy(next: (view: CanvasView, size: Viewport) => CanvasView) {
    if (unmeasured()) {
      return;
    }
    const goal = next(view, viewport);
    if (goal === view) {
      return;
    }
    touched = true;
    glideTo(goal);
  }

  export function follow(point: Point, scale: number) {
    if (camera.steady) {
      return;
    }
    const goal = cameraFor(view, viewport, point, scale);
    if (!goal) {
      return;
    }
    touched = true;
    glideTo(goal, SWARM_GLIDE_MS, easeInOut);
  }

  export function track(point: Point, scale: number) {
    if (camera.steady) {
      return;
    }
    cancelAnimationFrame(glide);
    touched = true;
    view = trackView(view, viewport, point, scale);
  }

  export function unfocus() {
    if (!before) {
      return;
    }
    const back = before;
    before = null;
    touched = back.touched;
    glideTo(back.view);
  }

  export function returnTo(kept: CanvasView | null) {
    if (unmeasured() || !kept || !showsAny(bounds, kept, viewport)) {
      fitStart();
      return;
    }
    before = null;
    touched = true;
    view = kept;
  }

  export function fitStart() {
    if (unmeasured()) {
      return;
    }
    before = null;
    touched = false;
    view = fitView(startBounds ?? bounds, viewport, insets);
  }

  export function fitAll() {
    if (unmeasured()) {
      return;
    }
    before = null;
    touched = false;
    glideTo(fitView(bounds, viewport, insets));
  }

  onDestroy(() => (cancelAnimationFrame(glide), cancelAnimationFrame(coasting), clearTimeout(fitTimer)));

  function fit() {
    view = fitView(bounds, viewport, insets);
    touched = false;
  }

  $effect(() => {
    onarea(viewport.w, viewport.h);
  });

  $effect(() => {
    if (still) {
      view = still;
      return;
    }
    if (unmeasured()) {
      return;
    }
    if (touched && !fitted && keeps && !untrack(() => keeps(view, viewport))) {
      touched = false;
    }
    if (camera.steady) {
      const first = !touched && !fitted && bounds.width > 0 && bounds.height > 0;
      first && (view = fitView(startBounds ?? bounds, viewport, insets));
      fitted = fitted || first || touched;
      return;
    }
    if (!touched && (!fitted || snapshots)) {
      view = fitView(startBounds ?? bounds, viewport, insets);
    }
    fitted = true;
  });

  let seenViewport = { w: 0, h: 0, left: 0, top: 0 };
  let seenDocks = untrack(() => camera.docks);

  $effect(() => {
    const box = root?.getBoundingClientRect();
    const now = { w: viewport.w, h: viewport.h, left: box?.left ?? 0, top: box?.top ?? 0 };
    const was = seenViewport;
    seenViewport = now;
    if (!camera.steady || !fitted || was.w === 0 || was.h === 0 || now.w === 0 || now.h === 0) {
      return;
    }
    const docks = untrack(() => camera.docks);
    const docked = docks !== seenDocks;
    seenDocks = docks;
    if (docked) {
      if (!untrack(() => touched)) {
        fitStart();
        return;
      }
      untrack(() => (view = heldStill(view, was, now)));
      return;
    }
    if (untrack(() => touched)) {
      untrack(() => (view = heldStill(view, was, now)));
      return;
    }
    clearTimeout(fitTimer);
    fitTimer = setTimeout(() => {
      if (!untrack(() => touched)) {
        fitStart();
      }
    }, VIEW_SETTLE_MS);
  });

  const taken: Record<string, Shot> = {};

  function shotNow(key: string): Shot | null {
    const frame = frames.find((one) => one.key === key);

    return frame ? { width: frame.width, height: frame.height, scale: sharpScaleOf({ zoom: view.scale, density: window.devicePixelRatio || 1, width: frame.width, height: frame.height }) } : null;
  }

  const RETAKE_DELAY_MS = 600;
  let retakeTimer: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    void settledView;
    void frames.map((one) => `${one.width}x${one.height}`).join();
    retakeTimer && clearTimeout(retakeTimer);
    retakeTimer = setTimeout(() => {
      for (const frame of frames) {
        const now = taken[frame.key] && mounted.has(frame.key) ? shotNow(frame.key) : null;
        now && needsRetake(taken[frame.key], now) && void shoot(frame.key);
      }
    }, RETAKE_DELAY_MS);

    return () => retakeTimer && clearTimeout(retakeTimer);
  });

  function shoot(key: string): Promise<void> {
    return snapshots ? Promise.resolve() : lane.ask(key);
  }

  const PICTURE_LIMIT_MS = 5000;
  const PICTURES_AT_ONCE = 2;
  const OUT_OF_VIEW = 1e9;

  async function takePicture(key: string): Promise<boolean> {
    const el = frameEls[key];
    const now = shotNow(key);
    const png = el ? await shotOf(el, now?.scale) : null;
    if (!png) {
      return el === undefined;
    }
    const frame = frames.find((one) => one.key === key);
    if (frame && holdBack(frame)) {
      return true;
    }
    shots[key] = png;
    unanswered = unanswered.filter((one) => one !== key);
    now && (taken[key] = now);
    onshot(key, png);

    return true;
  }

  function distanceOf(key: string): number {
    const frame = frames.find((one) => one.key === key);

    return frame ? gapToCentre(frame, view, viewport) + (touches(frame, view, viewport, 0) ? 0 : OUT_OF_VIEW) : Infinity;
  }

  const giveUpOn = (key: string) => imageOf(key) === undefined && !unanswered.includes(key) && (unanswered = [...unanswered, key]);

  const lane = pictureLane({ parallel: PICTURES_AT_ONCE, limitMs: PICTURE_LIMIT_MS, ready: calm.rest, rank: distanceOf, take: takePicture, missed: giveUpOn });

  export function retryPicture(key: string) {
    unanswered = unanswered.filter((one) => one !== key);
  }

  const drawn = $derived(viewport.w > 0 && frames.every((f) => srcOf(f) === null || !touches(f, settledView, viewport, 0) || imageOf(f.key) !== undefined || unanswered.includes(f.key) || cannotRender(f.key)));

  $effect(() => {
    ondrawn(drawn);
  });

  $effect(() => {
    const keys = stale?.keys;
    if (!keys) {
      return;
    }
    untrack(() => {
      for (const key of keys) {
        if (!mounted.has(key)) {
          delete shots[key];
          continue;
        }
        setTimeout(() => void shoot(key), RECAPTURE_DELAY_MS);
      }
    });
  });

  let reloaded: Record<string, number> = {};

  $effect(() => {
    const now = $state.snapshot(reload);
    untrack(() => {
      for (const key of Object.keys(now).filter((k) => now[k] !== reloaded[k])) {
        failed = failed.filter((k) => k !== key);
        unanswered = unanswered.filter((k) => k !== key);
        delete reasons[key];
        delete shots[key];
        forget(key);
      }
      reloaded = now;
    });
  });

  $effect(() => {
    void view;
    settle();
    if (untrack(() => touched)) {
      calm.moved();
    }
  });

  $effect(() => {
    onview?.(view, viewport, touched);
  });

  $effect(() => {
    onmoving(moving, settledView, viewport);
  });

  $effect(() => {
    if (touched && moving) {
      return;
    }
    const next = liveSet(mayBeLive(frames.filter((f) => srcOf(f) !== null), liveOnly, trusted), settledView, viewport, untrack(() => live), minLiveWidth, cap, pinned, (key) => imageOf(key) !== undefined && !moves(key), (key) => unanswered.includes(key));
    if (next.join() !== untrack(() => live).join()) {
      live = next;
    }
  });

  $effect(() => {
    if (!adaptive) {
      return;
    }
    const gauge = sampler ? { sample: sampler, stop: () => undefined } : meter();
    const timer = setInterval(() => {
      lastSample = gauge.sample();
      budget = nextBudget(budget, lastSample);
    }, tickMs);

    return () => (clearInterval(timer), gauge.stop());
  });

  function forget(key: string) {
    delete painted[key];
    delete paintedAt[key];
    loaded = new Set([...loaded].filter((k) => k !== key));
    ready = new Set([...ready].filter((k) => k !== key));
    unreport(key);
  }

  function unreport(key: string) {
    mountedFine = new Set([...mountedFine].filter((k) => k !== key));
  }

  export const revealed = (key: string): boolean => ready.has(key) && !cannotRender(key);

  export const reported = (key: string): boolean => mountedFine.has(key);

  export async function photograph(key: string, scale: number): Promise<string | null> {
    const el = frameEls[key];

    return el && revealed(key) ? shotOf(el, scale) : null;
  }

  function evict(key: string) {
    retiring = [...retiring, key];
    void (unanswered.includes(key) ? Promise.resolve() : shoot(key)).finally(() => {
      retiring = retiring.filter((k) => k !== key);
      forget(key);
    });
  }

  const poolPlan = () => planPool({ pool: untrack(() => pool), wanted: live, settled: loaded, cap: adaptive ? cap : Math.max(POOL_CAP, liveCap), maxLoading });

  function applyPlan(plan: ReturnType<typeof planPool>) {
    if (plan.pool.join() !== untrack(() => pool).join()) {
      pool = plan.pool;
    }
    plan.evicted.forEach(evict);
  }

  $effect(() => {
    const plan = poolPlan();
    if (!needsQuiet(untrack(() => pool), plan, loaded)) {
      applyPlan(plan);

      return;
    }

    return whenQuiet(() => untrack(() => applyPlan(poolPlan())));
  });

  function settled(key: string) {
    if (!loaded.has(key)) {
      loaded = new Set([...loaded, key]);
    }
  }

  function post(key: string, message: Record<string, unknown>) {
    const win = frameEls[key]?.contentWindow;
    const origin = frameEls[key] && originOfFrame(frameEls[key]!);
    if (win && origin && !stillBlank(win)) {
      win.postMessage(message, origin);
    }
  }

  const tell = (key: string, type: string) => post(key, { type });

  const moving = $derived(view !== settledView);
  const labelZoom = steppedZoom(untrack(() => view.scale));
  const labelScale = $derived(labelZoom(view.scale, moving ? Zooming.Moving : Zooming.Settled));
  const labels = $derived(labelMetrics(labelScale, 0));
  const zoomHeld = zoomHold({
    hold: (turn) => live.forEach((key) => post(key, { type: HOLD, turn })),
    free: (turn) => toHost({ kind: ToHost.FreePages, turn })
  });

  $effect(() => {
    const holds = desktopShell?.stretchesPages === true && relayed === null && !interactive && !stowed;
    const { scale } = view;
    untrack(() => zoomHeld.seen(scale, holds));
  });
  onDestroy(zoomHeld.stop);
  const restOf = (key: string) => rests !== null && (moving || rests(key));
  const tellRest = (key: string) => post(key, { type: REST, on: restOf(key) });

  $effect(() => {
    if (rests === null) {
      return;
    }
    const states = pool.map((key) => ({ key, on: restOf(key) }));
    untrack(() => states.forEach(({ key, on }) => post(key, { type: REST, on })));
  });

  function reloadFrame(key: string) {
    clearTimeout(navigating[key]?.timer);
    delete navigating[key];
    delete homes[key];
    retries[key] = (retries[key] ?? 0) + 1;
  }

  function handOver(from: string, frame: F) {
    const el = frameEls[from];
    const to = srcOf(frame);
    clearTimeout(navigating[from]?.timer);
    delete navigating[from];
    if (!el || to === null || frameEls[frame.key] || openingOf({ at: el?.dataset.url ?? null, to, bridged: bridged.has(from), failed: failed.includes(from) }) === Opening.Reload) {
      return;
    }

    const drawn = homes[from]?.drawn ?? `${generation}|${reload[from] ?? 0}|${retries[from] ?? 0}|${el.getAttribute('src')}`;
    frameEls[frame.key] = el;
    delete frameEls[from];
    homes[frame.key] = { src: el.getAttribute('src')!, drawn, natural: naturalOf(frame.key, to) };
    delete homes[from];
    el.dataset.url = to;
    bridged.delete(from);
    bridged.add(frame.key);
    forget(from);
    forget(frame.key);
    pool = pool.map((key) => (key === from ? frame.key : key));

    steer(frame.key, pathOf(to));
  }

  $effect(() => {
    const path = warm;
    if (path === null) {
      return;
    }
    untrack(() => {
      const key = frames.map((frame) => frame.key).find((one) => bridged.has(one));
      key && post(key, { type: PREFETCH, path });
    });
  });

  function steer(key: string, path: string) {
    const id = ++navigations;
    navigating[key] = { id, path, timer: setTimeout(() => reloadFrame(key), NAVIGATE_WAIT_MS) };
    post(key, { type: NAVIGATE, id, path });
  }

  function arrive(key: string) {
    clearTimeout(navigating[key]?.timer);
    delete navigating[key];
    settled(key);
    reveal(key);
  }

  function readyWhileSteering(key: string, path: string) {
    const steering = navigating[key];
    if (!steering) {
      return;
    }
    if (path === steering.path) {
      arrive(key);
      return;
    }
    post(key, { type: NAVIGATE, id: steering.id, path: steering.path });
  }

  $effect.pre(() => {
    const now = new Map(frames.map((frame) => [slotOf(frame), frame]));
    untrack(() => {
      now.forEach((frame, slot) => slotted[slot] !== undefined && slotted[slot] !== frame.key && handOver(slotted[slot], frame));
      slotted = Object.fromEntries([...now].map(([slot, frame]) => [slot, frame.key]));
    });
  });

  let relayed = $state<string | null>(null);
  let scrolling = $state(false);
  let pressed = $state(false);
  let replaying = false;
  const nativeKey = $derived(native !== null && !panMode && !interactive && editing !== native && ready.has(native) ? native : null);
  const takesInput = (key: string) => relayed === key && nativeKey === key && !pressed;

  $effect(() => {
    const key = nativeKey;
    if (key === null) {
      return;
    }
    post(key, { type: INPUT, on: true });

    return () => {
      post(key, { type: INPUT, on: false });
      relayed = null;
      scrolling = false;
    };
  });

  function oninput(event: MessageEvent) {
    if (event.data?.type !== INPUT_ON && event.data?.type !== INPUT_EVENT) {
      return;
    }
    const key = keyOfWindow(frameEls, event.source);
    if (key === null || key !== nativeKey) {
      return;
    }
    if (event.data.type === INPUT_ON) {
      relayed = key;
      return;
    }
    hear(key, event.data);
  }

  function hear(key: string, input: PageInput) {
    if (input.kind === ScrollPhase.Start || input.kind === ScrollPhase.End) {
      scrolling = input.kind === ScrollPhase.Start;
      onglide(scrolling);
      return;
    }
    const el = frameEls[key];
    const hit = hitOver(key);
    if (!el || !hit) {
      return;
    }
    replaying = true;
    input.kind === 'pointermove' && cross(hit, Crossing.Enter);
    isCrossing(input.kind) ? cross(hit, input.kind) : replayOn(hit, el, input);
    replaying = false;
  }

  const hitOver = (key: string) => frameEls[key]?.parentElement?.querySelector<HTMLElement>('.hit') ?? null;

  let inPage = false;

  function cross(hit: HTMLElement, crossing: Crossing) {
    const entering = crossing === Crossing.Enter;
    if (inPage === entering) {
      return;
    }
    inPage = entering;
    hit.dispatchEvent(new MouseEvent(crossing));
  }

  const hostHolds = () => !replaying && (pressed = true);
  const hostLetsGo = () => (pressed = false);

  function hostMoves(e: PointerEvent) {
    if (replaying) {
      return;
    }
    const hit = relayed === null ? null : hitOver(relayed);
    hit && cross(hit, Crossing.Leave);
    e.buttons === 0 && hostLetsGo();
  }

  function pressKey(e: KeyboardEvent): boolean {
    const onPage = e.target === document.body || (e.target instanceof Element && e.target.classList.contains('hit'));
    if (relayed === null || !onPage || !isScrollKey(e)) {
      return false;
    }
    e.preventDefault();
    post(relayed, { type: SCROLL_KEY, key: e.code, shiftKey: e.shiftKey });

    return true;
  }

  function followed(key: string, path: string | undefined) {
    const target = frames.find((frame) => frame.key === key)?.target;
    const route = path?.split('?')[0];
    if (path && route && target && !navigating[key] && !isInternalRoute(route) && !reportsTarget(route, target)) {
      onwander?.(path);
    }
  }

  function onsteered(event: MessageEvent) {
    const key = keyOfWindow(frameEls, event.source);
    if (key === null) {
      return;
    }
    if (event.data?.type === LOCATION || (event.data?.type === BRIDGE_READY && bridged.has(key))) {
      followed(key, event.data.path);
    }
    if (event.data?.type === BRIDGE_READY) {
      bridged.add(key);
      key === nativeKey && post(key, { type: INPUT, on: true });
      rests !== null && tellRest(key);
      readyWhileSteering(key, event.data.path);
      return;
    }
    if (event.data?.type !== NAVIGATED || navigating[key]?.id !== event.data.id) {
      return;
    }
    if (event.data.ok) {
      arrive(key);
      return;
    }
    reloadFrame(key);
  }

  function freeze(key: string) {
    if (snapshots && freezing === Freezing.AfterPaint) {
      tell(key, FREEZE);
    }
  }

  $effect(() => {
    const changed = refreshing;
    const thawed = freezing === Freezing.Never ? Object.keys(frameEls) : changed;
    untrack(() => thawed.forEach((key) => tell(key, THAW)));
  });

  function reveal(key: string) {
    if (!ready.has(key) && navigating[key] === undefined) {
      ready = new Set([...ready, key]);
    }
  }

  function onScreen(key: string) {
    const frame = frames.find((f) => f.key === key);

    return frame !== undefined && touches(frame, view, viewport, 0);
  }

  function tryReveal(key: string) {
    const geometry = painted[key];
    if (!geometry || ready.has(key)) {
      return;
    }
    const picture = snapshots?.[key];
    const verdict = revealOf({ picture: trusted(key), snapshot: picture?.geometry, live: geometry, waitedMs: performance.now() - (paintedAt[key] ?? 0), visible: onScreen(key), moving: touched && view !== settledView });
    if (verdict === Reveal.Now) {
      reveal(key);
    }
  }

  $effect(() => {
    void snapshots;
    void settledView;
    untrack(() => Object.keys(painted).forEach(tryReveal));
  });

  const TIMER_SLACK_MS = 50;
  const PAGE_BACKING = '#fff';
  let backdrops = $state<Record<string, string>>({});

  function onpageheight(event: MessageEvent) {
    if (event.data?.type !== PAGE_HEIGHT || !(event.data.documentHeight > 0)) {
      return;
    }
    const key = keyOfWindow(frameEls, event.source);
    key !== null && onheight(key, event.data.documentHeight, event.data.path);
  }

  function onpainted(event: MessageEvent) {
    if (event.data?.type !== PAINTED) {
      return;
    }
    const key = keyOfWindow(frameEls, event.source);
    key !== null && event.data.documentHeight > 0 && onheight(key, event.data.documentHeight, event.data.path);
    if (key === null || !event.data.geometry) {
      key !== null && reveal(key);
      return;
    }
    painted[key] = event.data.geometry;
    paintedAt[key] = performance.now();
    tryReveal(key);
    setTimeout(() => tryReveal(key), PATIENCE_MS + TIMER_SLACK_MS);
    onpaint(key, frameEls[key]!, event.data.geometry);
  }

  $effect(() => {
    void root;
    void viewport.w;
    void viewport.h;
    void camera.docks;
    rootRect = null;
  });

  onMount(() => {
    window.addEventListener('resize', readRootRect);
    window.addEventListener('message', onpainted);
    window.addEventListener('message', onpageheight);
    window.addEventListener('message', onsteered);
    window.addEventListener('message', oninput);

    return () => {
      window.removeEventListener('resize', readRootRect);
      window.removeEventListener('message', onpainted);
      window.removeEventListener('message', onpageheight);
      window.removeEventListener('message', onsteered);
      window.removeEventListener('message', oninput);
    };
  });

  function onload(key: string) {
    if (navigating[key]) {
      return;
    }
    settled(key);
    setTimeout(() => painted[key] === undefined && reveal(key), trusted(key) ? PAINT_FALLBACK_MS : 0);
    setTimeout(() => freeze(key), FREEZE_DELAY_MS);
    setTimeout(() => void shoot(key), FIRST_SHOT_DELAY_MS);
    setTimeout(() => tell(key, HEIGHT_ASK), FIRST_SHOT_DELAY_MS);
  }

  function register(node: HTMLIFrameElement, key: string) {
    let current = key;
    frameEls[key] = node;
    node.dataset.url = node.getAttribute('src')!;
    bridged.delete(key);
    forget(key);
    const giveUp = setTimeout(() => settled(current), LOAD_TIMEOUT_MS);
    const update = (next: string) => {
      frameEls[current] === node && current !== next && delete frameEls[current];
      current = next;
      frameEls[next] = node;
    };

    const destroy = () => {
      clearTimeout(giveUp);
      if (frameEls[current] === node) {
        delete frameEls[current];
        delete homes[current];
      }
    };

    return { update, destroy };
  }

  const pointOf = (e: { clientX: number; clientY: number }): Point => {
    const box = rootRect ?? readRootRect()!;

    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  const pageTook = (e: WheelEvent, kind: string) => e.target instanceof HTMLIFrameElement && (relayed !== null || kind === 'pan');

  function onwheel(e: WheelEvent) {
    const action = wheelOf(e);
    if (pageTook(e, action.kind)) {
      return;
    }
    relayed === null && e.preventDefault();
    if (scrollInside) {
      action.kind === 'pan' && scrollInside(action.dx, action.dy);
      return;
    }
    touched = true;
    onuser();
    const point = pointOf(e);
    nudge(action.kind === 'zoom' ? (current) => zoomAround(current, action.factor, point) : (current) => panBy(current, action.dx, action.dy));
  }

  const nudge = frameBatch<CanvasView, (current: CanvasView) => CanvasView>({ read: () => view, step: (current, move) => move(current), commit: (next) => (view = next), schedule: (run) => void requestAnimationFrame(run) });

  function guard(node: HTMLElement) {
    const release = guardTouch(node);

    return { destroy: release };
  }

  function attach(node: HTMLElement, wheel: Wheel) {
    const destroy = () => node.removeEventListener('wheel', onwheel);
    const update = (next: Wheel) => (destroy(), node.addEventListener('wheel', onwheel, { passive: next === Wheel.Passive }));
    update(wheel);

    return { update, destroy };
  }

  const fingers = pinching({ read: () => view, write: (next) => ((touched = true), (view = next)) });

  const insideRoot = (e: Event) => e.target instanceof Node && root?.contains(e.target) === true;

  function fingerDown(e: PointerEvent) {
    if (still !== null || !insideRoot(e)) {
      return;
    }
    fingers.down(e);
    if (fingers.active()) {
      onuser();
      e.stopPropagation();
    }
  }

  function fingerMove(e: PointerEvent) {
    fingers.move(e);
    fingers.active() && e.stopPropagation();
  }

  let coasting = 0;

  function coast(speed: Speed) {
    let at = performance.now();
    let v = speed;
    const frame = (now: number) => {
      const step = flickStep(v, Math.min(now - at, 50));
      at = now;
      v = step.v;
      view = panBy(view, step.dx, step.dy);
      coasting = v.x === 0 && v.y === 0 ? 0 : requestAnimationFrame(frame);
    };
    coasting = requestAnimationFrame(frame);
  }

  function drag(start: Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerId'> & { pointerType?: string }) {
    cancelAnimationFrame(coasting);
    readRootRect();
    let last = { x: start.clientX, y: start.clientY };
    const samples: FlickSample[] = [];
    const move = (e: PointerEvent) => {
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
      nudge((current) => panBy(current, dx, dy));
    };
    const end = () => {
      nudge.flush();
      start.pointerType === 'touch' && !fingers.active() && coast(velocityOf(samples));
      panning = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      root?.releasePointerCapture?.(start.pointerId);
    };
    panning = true;
    touched = true;
    onuser();
    root?.setPointerCapture?.(start.pointerId);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  const placeOf = ({ x, y, scale }: CanvasView) => (still !== null && scale === 1 ? `left:${x}px;top:${y}px` : `transform:translate3d(${x}px,${y}px,0) scale(${scale})`);

  const grabbable = (target: EventTarget | null) => target instanceof Element && (target === root || target.classList.contains('world') || target.classList.contains('hit'));

  function pendingDrag(start: PointerEvent) {
    const from = { clientX: start.clientX, clientY: start.clientY, pointerId: start.pointerId, pointerType: start.pointerType };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    const move = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < PAN_THRESHOLD_PX) {
        return;
      }
      stop();
      if (claims()) {
        return;
      }
      swallowNextClick();
      drag(from);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  function swallowNextClick() {
    const eat = (e: MouseEvent) => (e.stopPropagation(), e.preventDefault());
    window.addEventListener('click', eat, { capture: true, once: true });
    window.addEventListener('pointerup', () => setTimeout(() => window.removeEventListener('click', eat, { capture: true })), { once: true });
  }

  function press(e: PointerEvent) {
    cancelAnimationFrame(coasting);
    if (still !== null) {
      return;
    }
    const overPage = (e.target as Element).closest('[data-over-page]') !== null;
    if (panMode && camera.steady && !held && e.button === PRIMARY_BUTTON && !overPage) {
      pendingDrag(e);
      return;
    }
    if (e.button === MIDDLE_BUTTON || ((held || panMode) && e.button === PRIMARY_BUTTON && !overPage)) {
      e.preventDefault();
      e.stopPropagation();
      drag(e);
      return;
    }
    if (e.button === PRIMARY_BUTTON && e.pointerType === 'touch' && root && panStartsOn(e.target, root)) {
      pendingDrag(e);
      return;
    }
    if (e.button === PRIMARY_BUTTON && grabbable(e.target)) {
      onempty ? onempty(e) : pendingDrag(e);
    }
  }

  function step(direction: 1 | -1) {
    touched = true;
    onuser();
    view = stepView(view, direction, viewport);
  }

  function run(key: CanvasKey) {
    const actions: Record<CanvasKey, () => void> = {
      [CanvasKey.In]: () => step(1),
      [CanvasKey.Out]: () => step(-1),
      [CanvasKey.Fit]: fit,
      [CanvasKey.Actual]: () => ((touched = true), (view = actualView(view, viewport))),
      [CanvasKey.Close]: onclose
    };
    actions[key]();
  }

  function onkeydown(e: KeyboardEvent) {
    if (stowed || pressKey(e)) {
      return;
    }
    if (still !== null || isTyping(e.target as HTMLElement | null) || escapeHeldByLayer(e)) {
      return;
    }
    if (e.code === SPACE_CODE) {
      if (keyboardOn(e.target)) {
        return;
      }
      e.preventDefault();
      held = true;
      return;
    }
    const key = canvasKeyOf(e);
    if (key) {
      e.preventDefault();
      run(key);
    }
  }

  const keyboardOn = (target: EventTarget | null) => target instanceof Element && target.matches('button:focus-visible, summary:focus-visible, [role=button]:focus-visible');

  const onkeyup = (e: KeyboardEvent) => e.code === SPACE_CODE && (held = false);

  function onmessage(e: MessageEvent) {
    const status = statusOf(e.data);
    const key = status && Object.keys(frameEls).find((k) => frameEls[k]?.contentWindow === e.source);
    if (!status || !key) {
      return;
    }
    status.kind === 'ready' && ((backdrops[key] = status.backdrop ?? PAGE_BACKING), (mountedFine = new Set([...mountedFine, key])));
    status.kind === 'failed' && unreport(key);
    onstatus?.(key, status);
    if (status.kind === 'failed' && !failed.includes(key)) {
      failed = [...failed, key];
      reasons[key] = status.reason;
    }
  }
</script>

<svelte:window {onkeydown} {onkeyup} {onmessage} onblur={() => (held = false)} onpointerdowncapture={(e) => (fingerDown(e), hostHolds())} onpointermovecapture={(e) => (fingerMove(e), hostMoves(e))} ondragentercapture={hostHolds} onpointerupcapture={(e) => (fingers.up(e), hostLetsGo())} onpointercancelcapture={(e) => (fingers.up(e), hostLetsGo())} ondropcapture={hostLetsGo} ondragendcapture={hostLetsGo} />

<div
  class="canvas"
  class:pan-mode={panMode}
  class:interactive
  class:still={still !== null}
  class:moving
  class:scrolling
  role="application"
  aria-label={label}
  data-testid={testid}
  data-scale={view.scale}
  bind:this={root}
  bind:clientWidth={viewport.w}
  bind:clientHeight={viewport.h}
  use:attach={relayed === null ? Wheel.Blocking : Wheel.Passive}
  use:guard
  onpointerdowncapture={press}
>
  <div class="world" style={`${placeOf(view)};--zoom:${labelScale};--tag-scale:${tagScale(labelScale)};--label:${labels.font}px;--label-pad:${labels.pad}px`}>
    {@render world?.()}

    {#each frames as frame (slotOf(frame))}
      {@const hit = hitOf(frame)}
      <div class="frame" class:snug style={`left:${frame.x}px;top:${frame.y}px;width:${frame.width}px;height:${frame.height}px`} data-testid="canvas-frame" data-key={frame.key} data-live={live.includes(frame.key)} data-rendered={!cannotRender(frame.key)} data-snap={Boolean(imageOf(frame.key))}>
        {#if titleRow}<div class="frame-label row" class:free={labelRoom !== null} style:max-width={labelRoom?.(frame) != null ? `${labelRoom(frame)}px` : null} title={frameLabel(frame)} data-testid="frame-title">{@render titleRow(frame)}</div>{:else}<span class="frame-label" class:onhover={frameLabels === 'hover'} class:grab={onlabeldown !== undefined} data-testid="frame-title" onpointerdown={(e) => onlabeldown?.(frame, e)}>{frameLabel(frame)}{#if frameBadge?.(frame)}<em class="badge" data-testid="canvas-badge">{frameBadge(frame)}</em>{/if}</span>{/if}
        {#if imageOf(frame.key)}<img class="shot" class:refreshing={revalidating(frame)} src={imageOf(frame.key)} alt="" draggable="false" decoding="async" />{#if revalidating(frame)}<span class="refreshing-badge" data-testid="canvas-refreshing" role="status" aria-label="Updating picture"></span>{/if}{:else}
          <div class="card" data-covered={ready.has(frame.key) && !cannotRender(frame.key)} data-state={stateOf(frame.key)}>{@render card(frame, stateOf(frame.key), reasons[frame.key] ?? '')}</div>
        {/if}
        {#if snapshots?.[frame.key]?.capped}<div class="more" data-testid="canvas-continues">continues…</div>{/if}
        {#if mounted.has(frame.key) && srcOf(frame) !== null}
          {#key drawnOf(frame)}<iframe {...canvasFrame} use:register={frame.key} src={srcAttrOf(frame)!} name={frameName(nameOf(frame))} aria-label={frameLabel(frame)} tabindex="-1" data-ready={ready.has(frame.key)} class:shown={liveShown(frame)} class:editing={editing === frame.key || takesInput(frame.key)} class:blend={imageOf(frame.key) !== undefined} style:background={liveShown(frame) ? (backdrops[frame.key] ?? PAGE_BACKING) : null} onload={() => onload(frame.key)} style={`width:${frame.width}px;height:${frame.height}px`}></iframe>{/key}
        {/if}
        {#if flash?.key === frame.key}{#key flash.id}<AgentFlash rect={flash.rect} selector={flash.selector} show={flash.show} {page} />{/key}{/if}
        {#if !snug && still === null}{#each CORNERS as corner (corner)}<i class={`corner ${corner}`} aria-hidden="true"><b></b></i>{/each}{/if}
        <button type="button" class="hit" class:passthrough={((interactive || (panMode && !camera.steady)) && liveShown(frame)) || editing === frame.key || takesInput(frame.key)} disabled={!hit.enabled} aria-label={hit.label} {...{ 'aria-description': hit.description }} data-testid="canvas-open" onmouseenter={() => onhover?.(frame)} onmouseleave={() => onhover?.(null)} onpointerdown={(e) => onpress?.(frame, e)} onpointermove={(e) => onaim?.(frame, e)} ondblclick={(e) => ondblopen?.(frame, e)} onclick={(e) => onopen(frame, e)} oncontextmenu={(e) => onmenu?.(frame, e)}></button>
      </div>
    {/each}
    {@render overlay?.()}
  </div>

  {#if held || panning}<div class="panner" class:grabbing={panning} data-testid="canvas-panner"></div>{/if}


  {#if still === null && zoombar}<div class="zoombar" data-testid="canvas-zoom" data-percent={percentOf(view.scale)}>
    {#if zoomControls === ZoomControls.Shown}
      <button type="button" aria-label="Zoom out" title="Zoom out (-)" onclick={() => step(-1)}><Minus size={16} strokeWidth={1.5} /></button>
      <span class="percent" data-testid="canvas-percent">{percentOf(view.scale)}</span>
      <button type="button" aria-label="Zoom in" title="Zoom in (+)" onclick={() => step(1)}><Plus size={16} strokeWidth={1.5} /></button>
      <button type="button" aria-label="Zoom to fit" title="Zoom to fit (0)" data-testid="canvas-fit" onclick={fit}><Maximize size={16} strokeWidth={1.5} /></button>
      {#if bar}<span class="sep" aria-hidden="true"></span>{/if}
    {/if}
    {@render bar?.()}
  </div>{/if}
  {@render hud?.()}
  {#if debug && adaptive}<div class="debug" data-testid="canvas-debug">live {live.length}/{budget} · {Math.round(lastSample?.fps ?? 0)} fps · long {lastSample?.longTasks ?? 0} · heap {lastSample === null || lastSample.heapRatio === null ? 'n/a' : Math.round(lastSample.heapRatio * 100) + '%'}</div>{/if}
</div>

<style>
  @media (pointer: coarse) {
    .canvas,
    .canvas :global(*) {
      touch-action: none;
      -webkit-touch-callout: none;
      -webkit-user-select: none;
      user-select: none;
    }

    .canvas :global(textarea),
    .canvas :global(input),
    .canvas :global([contenteditable]) {
      -webkit-user-select: text;
      user-select: text;
    }

    .canvas :global(img) {
      -webkit-user-drag: none;
    }
  }

  .canvas {
    --skeleton: color-mix(in srgb, var(--ui-text) 7%, transparent);
    position: absolute;
    inset: var(--canvas-top, var(--top-row)) 0 var(--canvas-bottom, 0) 0;
    z-index: 20;
    touch-action: none;
    overscroll-behavior: none;
    overflow: hidden;
    background-color: var(--canvas-bg, var(--ui-canvas-bg));
    background-image: radial-gradient(circle, var(--canvas-dot, color-mix(in srgb, var(--ui-text) 14%, transparent)) 1px, transparent 1px);
    background-size: 24px 24px;
    user-select: none;
  }

  .canvas.still {
    background-color: var(--ui-backdrop);
    background-image: none;
  }

  .canvas.still iframe {
    background: #fff;
  }

  .canvas.still .frame {
    contain: none;
    container-type: normal;
    border-radius: 0;
    box-shadow: none;
  }

  .canvas.still .world {
    will-change: auto;
  }

  .canvas.still .hit {
    outline: none;
  }

  .canvas.still .frame-label {
    display: none;
  }

  .canvas.pan-mode,
  .canvas.pan-mode .hit {
    cursor: grab;
  }

  .hit.passthrough {
    pointer-events: none;
  }

  .canvas.pan-mode iframe.shown,
  .canvas.interactive iframe.shown,
  .frame iframe.editing {
    pointer-events: auto;
  }

  .world {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    transform-origin: 0 0;
    will-change: transform;
  }

  .frame {
    position: absolute;
    container-type: inline-size;
    contain: layout style;
    --corner: 10px;
    border-radius: var(--corner);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent),
      0 4px 18px color-mix(in srgb, #000 12%, transparent);
  }

  .frame.snug {
    background-color: var(--ui-canvas-bg);
    background-image: conic-gradient(color-mix(in srgb, var(--ui-text) 6%, transparent) 25%, transparent 0 50%, color-mix(in srgb, var(--ui-text) 6%, transparent) 0 75%, transparent 0);
    background-size: 16px 16px;
    container-type: size;
  }

  .frame.snug iframe {
    background: transparent;
  }

  .card {
    overflow: hidden;
  }

  .card,
  .more,
  .snug .shot,
  .snug iframe {
    border-radius: inherit;
  }

  .corner {
    position: absolute;
    width: var(--corner);
    height: var(--corner);
    overflow: hidden;
    pointer-events: none;
  }

  .corner b {
    position: absolute;
    width: calc(var(--corner) * 4);
    height: calc(var(--corner) * 4);
    border-radius: var(--corner);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, var(--canvas-bg, var(--ui-canvas-bg))),
      0 0 0 calc(var(--corner) * 4) color-mix(in srgb, #000 6%, var(--canvas-bg, var(--ui-canvas-bg)));
  }

  .corner.tl {
    top: 0;
    left: 0;
  }

  .corner.tr {
    top: 0;
    right: 0;
  }

  .corner.bl {
    bottom: 0;
    left: 0;
  }

  .corner.br {
    bottom: 0;
    right: 0;
  }

  .corner.tl b {
    top: 0;
    left: 0;
  }

  .corner.tr b {
    top: 0;
    right: 0;
  }

  .corner.bl b {
    bottom: 0;
    left: 0;
  }

  .corner.br b {
    bottom: 0;
    right: 0;
  }

  .card[data-state='loading']:not([data-covered='true']),
  .card[data-state='waiting'] {
    background:
      linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--ui-text) 7%, transparent) 50%, transparent 70%) 0 0 / 200% 100%,
      linear-gradient(var(--skeleton), var(--skeleton)) 8% 7% / 18% 3% no-repeat,
      linear-gradient(var(--skeleton), var(--skeleton)) 8% 22% / 62% 7% no-repeat,
      linear-gradient(var(--skeleton), var(--skeleton)) 8% 33% / 44% 7% no-repeat,
      linear-gradient(var(--skeleton), var(--skeleton)) 8% 48% / 84% 24% no-repeat,
      linear-gradient(var(--skeleton), var(--skeleton)) 8% 78% / 40% 4% no-repeat,
      linear-gradient(var(--skeleton), var(--skeleton)) 8% 86% / 54% 4% no-repeat;
  }

  .card[data-state='loading']:not([data-covered='true']) {
    outline: calc(1px / var(--zoom, 1)) dashed color-mix(in srgb, var(--ui-accent) 55%, transparent);
    outline-offset: calc(-1px / var(--zoom, 1));
    animation: shimmer 1.4s linear infinite;
  }

  .snug .card {
    gap: 0.4em;
    padding: 0 6cqw;
    font-size: clamp(9px, 7cqw, 40px);
    text-align: center;
  }

  .snug .card[data-covered='true'] {
    display: none;
  }

  .snug .card[data-state='loading'] {
    background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--ui-text) 7%, transparent) 50%, transparent 70%) 0 0 / 200% 100%;
    animation: shimmer 1.4s linear infinite;
  }

  .snug .card :global(.interactive) {
    position: relative;
    z-index: 2;
    max-width: 100%;
    pointer-events: auto;
  }

  .snug .card :global(.note) {
    opacity: 0.6;
    pointer-events: auto;
    position: relative;
    z-index: 1;
  }

  .canvas.moving .card,
  .canvas.moving .refreshing-badge {
    animation-play-state: paused;
  }

  @keyframes shimmer {
    from {
      background-position: 100% 0;
    }

    to {
      background-position: -100% 0;
    }
  }

  .frame-label {
    position: absolute;
    bottom: 100%;
    left: 0;
    padding-bottom: var(--label-pad);
    color: var(--ui-text-2);
    max-width: 100%;
    overflow: hidden;
    font-size: var(--label);
    line-height: 1.25;
    text-overflow: ellipsis;
    white-space: nowrap;
    transition: opacity var(--ui-dur-fast);
  }

  .frame-label.row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    gap: 0.5em;
    overflow: hidden;
  }

  .frame-label.row.free {
    width: max-content;
    min-width: 100%;
    max-width: none;
  }

  .frame-label.grab {
    cursor: grab;
  }

  .frame-label.onhover {
    opacity: 0;
  }

  .frame:hover .frame-label.onhover {
    opacity: 1;
  }

  .badge {
    margin-left: 0.6em;
    color: var(--ui-text-3, var(--ui-text-2));
    font-size: 0.85em;
    font-style: normal;
    opacity: 0.7;
  }

  .shot {
    object-fit: cover;
    object-position: left top;
  }

  .shot,
  iframe {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    pointer-events: none;
  }

  iframe {
    visibility: hidden;
    opacity: 0;
    background: transparent;
  }

  iframe.shown {
    visibility: visible;
    opacity: 1;
  }

  iframe.blend {
    transition: opacity var(--swap-blend, 120ms) linear;
  }

  .debug {
    position: absolute;
    top: 8px;
    right: 8px;
    padding: 2px 8px;
    border-radius: 6px;
    background: rgb(0 0 0 / 70%);
    color: #fff;
    font: 11px monospace;
    pointer-events: none;
  }

  .card {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: calc(4px / var(--zoom));
    color: var(--ui-text-2);
    font-size: min(calc(13px / var(--zoom)), 6cqw);
  }

  .card > :global(*) {
    max-width: 90%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .shot.refreshing {
    opacity: 0.5;
  }

  .refreshing-badge {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 14px;
    height: 14px;
    border: 2px solid color-mix(in srgb, var(--ui-text) 25%, transparent);
    border-top-color: var(--ui-text);
    border-radius: var(--ui-radius-full);
    animation: refreshing-spin 0.8s linear infinite;
    pointer-events: none;
  }

  @keyframes refreshing-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .more {
    position: absolute;
    inset: auto 0 0 0;
    display: grid;
    align-items: end;
    justify-items: center;
    height: min(16%, 480px);
    padding-bottom: 1.2em;
    background: linear-gradient(transparent, color-mix(in srgb, var(--ui-panel) 94%, transparent) 70%);
    color: var(--ui-text-3);
    font-size: min(calc(11px / var(--zoom)), 5cqw);
    font-weight: 500;
    letter-spacing: 0.02em;
    pointer-events: none;
  }

  .card :global(b) {
    color: var(--ui-text);
    font-weight: 500;
  }

  .hit {
    position: absolute;
    inset: 0;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .hit:hover:not(:disabled),
  .hit:focus-visible {
    border-radius: inherit;
    outline: calc(2px / var(--zoom)) solid var(--ui-accent);
    outline-offset: calc(2px / var(--zoom));
  }

  .hit:disabled {
    cursor: default;
  }

  .frame:has(.frame-label.row:hover)::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    border-radius: inherit;
    outline: calc(2px / var(--zoom)) solid var(--ui-accent);
    outline-offset: calc(2px / var(--zoom));
  }

  .frame:hover .frame-label.row,
  .frame-label.row:hover {
    color: var(--ui-accent-text);
  }

  .frame:has(.hit:hover:not(:disabled)) .frame-label {
    color: var(--ui-accent-text);
  }

  .panner {
    position: absolute;
    inset: 0;
    z-index: 5;
    cursor: grab;
  }

  .panner.grabbing {
    cursor: grabbing;
  }


  .zoombar {
    position: absolute;
    bottom: 12px;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent),
      0 6px 20px color-mix(in srgb, #000 28%, transparent);
    transform: translateX(-50%);
  }

  .zoombar :global(.sep) {
    width: 1px;
    height: 16px;
    margin: 0 4px;
    background: var(--ui-divider);
  }

  .zoombar :global(button) {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .zoombar :global(button:hover) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .zoombar :global(button.on) {
    background: color-mix(in srgb, var(--ui-accent) 18%, transparent);
    color: var(--ui-accent);
  }

  .percent {
    min-width: 44px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
</style>
