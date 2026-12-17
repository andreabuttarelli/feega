<script lang="ts">
  import { WhereField } from './editor-mode';
  import { viewFacts } from './view-facts.svelte';
  import CanvasShell from './CanvasShell.svelte';
  import { replayOnFrame, shotOf } from './canvas-shot';
  import SwarmLayer from './SwarmLayer.svelte';
  import AgentCursors from './AgentCursors.svelte';
  import { spots, type Spot } from './agent-spots.svelte';
  import { placeSpots, whoIs, type AgentCursorView } from './agent-place';
  import { targetSelector } from '../agents/agent-point';
  import { roster } from './roster.svelte';
  import { lookBook } from './look-book.svelte';
  import { dock } from './swarm-dock.svelte';
  import { runOf } from './swarm-runs';
  import { RunPhase, swarmRun, type SwarmPort } from './swarm-run.svelte';
  import { swarmFixPrompt } from './swarm-fix';
    import { swarmLive, type CardRef, type LivePort } from './swarm-live.svelte';
  import { PilotKind, personasOf, type GoalRow } from './swarm-setup';
  import { SWARM_ZOOM } from './swarm-camera';
  import { CameraEvent, CameraMode, movesCamera, nextMode } from './swarm-camera-mode';
  import { withReached } from './swarm-reached';
  import { agentLink } from './swarm-agent';
  import { allowedOrigin } from '../swarm/origin';
  import { stubPilot } from '../swarm/stub-pilot';
  import type { LivePersona, Observation } from '../swarm/types';
  import { LOCATE, LOCATE_SELECTOR, OBSERVE, moveStep, replayOf } from './swarm-replay';
  import { Act, Screen, type Scenario } from './swarm-scenario';
  import { onDestroy, tick, untrack } from 'svelte';
  import { capturer, liveSnap } from './canvas-capture';
  import { cardLinks } from './canvas-links';
    import { pageUrlOf } from './app-address';
  import { externalLabel, frameIsExternal, isExternal } from './external-pages';
  import { startBoundsOf, unionOf, type Bounds, type CanvasFrame } from './canvas-layout';
  import { openOf, type CanvasOpen } from './canvas-open';
  import { unsavedSnaps } from './canvas-cache';
  import { sessionSnaps } from './canvas-session';
  import type { CachedSnap } from '../host/flows-cache';
  import { emptyFlowsView, prunedView, type FlowsViewState } from './flows-view-state';
  import { retakeNeeded, type Geometry } from './canvas-geometry';
  import { SNAP_CONCURRENCY, StateWay, snapFor, snapQueue, type BranchSnap, type SnapAnchor, type SnapJob } from './canvas-snaps';
  import { pageKeysOf } from './canvas-stale';
  import { groupBounds, isTyping, percentOf, viewChanged, ZoomControls, type CanvasView, type Point, type Viewport } from './canvas-view';
  import Breadcrumb from './Breadcrumb.svelte';
  import { KEY, type Pick } from '../messages';
  import ExampleField from './ExampleField.svelte';
  import { FocusKind, landingOf, type FlowsFocus } from './flows-focus';
  import RecordedFlows from './RecordedFlows.svelte';
  import FlowsEmpty from './FlowsEmpty.svelte';
  import ExamplePicker from './ExamplePicker.svelte';
  import { hintShown } from './flows-ask';
  import { cardBridge } from './card-bridge';
  import { PickMode, askViewOf, isElement, pointInCard, slotOf, worldRect } from './flow-picks';
  import { flowPicks } from './flow-picks.svelte';
  import StickyNotes from './StickyNotes.svelte';
  import { layoutRecorded, recordedArrows } from './recorded-layout';
  import type { FlowMark, Results } from './flow-status';
  import { newNote, type LoadedFlow, type Note } from '../host/flow-record';
  import StickyNote from '@lucide/svelte/icons/sticky-note';
  import MessageSquare from '@lucide/svelte/icons/message-square';
  import FlowArrows from './FlowArrows.svelte';
  import Plus from '@lucide/svelte/icons/plus';
  import Play from '@lucide/svelte/icons/play';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import PlayView from './PlayView.svelte';
  import { dropOf, type Drop } from './reorder';
  import { PLAY_KEY, focusedKey, liveKeys, pageDevices, pageKeys, snugPage } from './page-view';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import { emptyFlowLayout, isEmptyLayout, type FlowLayout, type FrameBox } from '../host/flow-layout-file';
  import { GestureKind, Handle, freeBox, isCopy, presetOf, boxOfFrame, frameKey, isPage, layoutOf, movedBox, placedFrames, resizedBox, restHeight, sizeOfBox, variantIdOf, variantKey, deviceKey } from './flow-boxes';
  import { FLOW_ROW_HEAD, shownDevices, toggleDevice, type Devices } from './flow-layout';
  import { sectionedLayout } from './flow-sections';
  import { flowStates } from './flow-states.svelte';
  import { NoticeKind, alertText, brokenLabel } from './card-alert';
  import { Reach } from './card-replay';
  import CardNotice from './CardNotice.svelte';
  import SectionLabels from './SectionLabels.svelte';
  import FlowsTopBar from './FlowsTopBar.svelte';
  import { DeviceMode, deviceOfFlow } from './flow-devices';
  import type { TestAccount } from '../host/test-account';
  import { NodeKind, chipOf, toggleAll, treeEdgesOf, treeOf } from './flow-tree';
  import { arrowsOf, edgesOf, isErrorPage, type Arrow } from './flows';
  import { hoverGrace } from './hover-grace';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import Tablet from '@lucide/svelte/icons/tablet';
  import Monitor from '@lucide/svelte/icons/monitor';
  import type { FilesChange } from './files-change';
  import type { PageTarget, Thread } from './comments';
  import SnapComposer from './SnapComposer.svelte';
  import IssueBadge from './IssueBadge.svelte';
  import SiteChecks from './SiteChecks.svelte';
  import CheckMarkers from './CheckMarkers.svelte';
  import ScanSearch from '@lucide/svelte/icons/scan-search';
  import { siteChecks } from './site-checks.svelte';
  import type { CommentDraft } from '../host/cloud-api';
  import PinLayer, { type PinBox } from './PinLayer.svelte';
  import { elementUnder, sourceOfText, type Rect, type SnapAsk } from './snapshot-comments';
  import type { PageRow } from './pages';
  import { SIZES, Size } from './sizes';
  import VariantBand from './VariantBand.svelte';
  import { nextName } from './page-variant-menu';
  import { bandOf, type BandCard } from './variant-band';
  import type { VariantsView } from '../host/page-variants';
  import type { Proposal } from '../host/proposals/proposal';

  type Props = { focus?: string | null; synced?: boolean; account?: TestAccount | null; details?: boolean; onselect?: (context: string | null) => void; onmenu?: (pick: Pick, at: Point) => void; onpick?: (pick: Pick | null, card: string | null) => void; swarmLink?: ReturnType<typeof agentLink> | null; swarm?: Scenario | null; pageVariants?: VariantsView | null; proposals?: Proposal[]; onvariant?: (id: string | null, route: string) => void; onnewvariant?: (name: string, route: string) => void; restored?: FlowsViewState; onstate?: (state: FlowsViewState) => void; cacheStamp?: number; onsnaps?: (entries: CachedSnap[]) => void; landOn?: FlowsFocus | null; threads?: Thread[]; activePin?: string | null; commentsOn?: boolean; onsnapcomment?: (draft: CommentDraft) => void; onpin?: (id: string) => void; flows?: LoadedFlow[]; notes?: Note[]; results?: Results; marks?: Record<string, FlowMark>; replaying?: string | null; onask?: (prompt: string) => void; onexample?: (route: string, path: string) => void; onlinks?: (paths: string[]) => void; hintDismissed?: boolean; ondismisshint?: () => void; onrecord?: () => void; onreplay?: (slug: string) => void; onsignin?: () => void; signinIcon?: string; onnotes?: (notes: Note[]) => void; layout?: FlowLayout; layoutResets?: number; onlayout?: (layout: FlowLayout) => void; rows: PageRow[]; base: string; current?: Pick | null; layerHover?: Pick | null; canUndo?: boolean; onundo?: () => void; onedit?: (at: Point) => void; ondrop?: (pick: Pick, drop: Drop) => void; onframe?: (key: string) => void; onopen: (target: CanvasOpen) => void; onadd: (pattern: string, path: string) => void; oncomment: (page: PageTarget) => void; onclose: () => void; changed: FilesChange | null };

  let { focus = null, synced = false, account = null, details = true, onselect = () => undefined, onmenu = () => undefined, onpick = () => undefined, swarmLink = null, swarm = null, pageVariants = null, proposals = [], onvariant = () => undefined, onnewvariant = () => undefined, restored = emptyFlowsView(), onstate = () => undefined, cacheStamp = 0, onsnaps = () => undefined, landOn = null, threads = [], activePin = null, commentsOn = false, onsnapcomment = () => undefined, onpin = () => undefined, flows = [], notes = [], results = {}, marks = {}, replaying = null, onask = () => undefined, onexample = () => undefined, onlinks = () => undefined, hintDismissed = false, ondismisshint = () => undefined, onrecord = () => undefined, onreplay = () => undefined, onsignin = () => undefined, signinIcon, onnotes = () => undefined, layout: layoutIn = emptyFlowLayout(), layoutResets = 0, onlayout = () => undefined, rows: rowsIn, base, current = null, layerHover = null, canUndo = false, onundo = () => undefined, onedit = () => undefined, ondrop = () => undefined, onframe = () => undefined, onopen, onadd, oncomment, onclose, changed }: Props = $props();
  let pinned = $state<string[]>([]);
  let reached = $state<{ route: string; from: string }[]>([]);
  const rows = $derived(focus === null ? (swarm ? withReached(rowsIn, reached) : []) : rowsIn.filter((row) => row.route === focus));

  const FLOWS_MIN_LIVE_WIDTH = 250;

  let snaps = $state<Record<string, { target: string; url: string; capped: boolean; height: number; anchors?: SnapAnchor[]; branches?: BranchSnap[]; geometry?: Geometry }>>({});
  let open = $state<string[]>(untrack(() => restored.open));
  let devices = $state<Devices>(untrack(() => (Object.keys(layoutIn.devices).length > 0 ? (layoutIn.devices as Devices) : restored.devices)));
  let boxes = $state<Record<string, FrameBox>>(untrack(() => layoutIn.boxes));
  let hidden = $state<string[]>(untrack(() => layoutIn.hidden));
  let removed = $state<string[]>(untrack(() => restored.removed));
  let copies = $state<string[]>(untrack(() => layoutIn.copies));
  let full = $state<string[]>(untrack(() => layoutIn.full));
  let menuOpen = $state(false);
  let selected = $state<string | null>(null);
  let gesture = $state<{ key: string; kind: GestureKind; box: FrameBox } | null>(null);
  let navOpen = $state<string[]>(untrack(() => restored.navOpen));
  let touched = $state(false);
  let activeKey = $state<string | null>(null);
  let hovered = $state<string | null>(null);
  let hoverKey = $state<string | null>(null);
  let playing = $state<string | null>(null);
  let failed = $state<string[]>([]);
  let refreshing = $state<string[]>([]);
  let view = $state<CanvasView>({ scale: 1, x: 0, y: 0 });
  let viewport = $state<Viewport>({ w: 0, h: 0 });

  const queue = snapQueue({ max: SNAP_CONCURRENCY, store: sessionSnaps, capture: (job) => capturer(base)(job), changed: publish });

  const SAVE_QUIET_MS = 300;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let snapTimer: ReturnType<typeof setTimeout> | undefined;

  const filesOfKey = (key: string): string[] => {
    const route = layout.frames.find((f) => f.key === key)?.route ?? key.split('::')[0];
    const row = rows.find((r) => r.route === route);

    return [...new Set([...(row?.file ? [row.file] : []), ...(row?.sourced ?? [])])];
  };

  const sendSnaps = () => {
    const entries = unsavedSnaps(queue.snaps, filesOfKey);
    if (entries.length > 0) {
      onsnaps(entries);
    }
  };

  function publish() {
    snaps = Object.fromEntries(queue.snaps);
    refreshing = queue.stale();
    failed = [...queue.failed];
    clearTimeout(snapTimer);
    snapTimer = setTimeout(sendSnaps, SAVE_QUIET_MS);
  }

  publish();

  $effect(() => {
    if (cacheStamp > 0) {
      untrack(publish);
    }
  });

  let liveHeights = $state<Record<string, number>>({});
  const heights = $derived.by(() => {
    const known = Object.fromEntries(Object.entries(snaps).filter(([, snap]) => snap.height > 0).map(([key, snap]) => [key, snap.height]));

    return focus === null ? known : { ...known, ...Object.fromEntries(Object.entries(liveHeights).map(([key, tall]) => [key, Math.max(tall, known[key] ?? 0)])) };
  });
  const grew = (key: string, tall: number) => tall > (liveHeights[key] ?? 0) && (liveHeights[key] = tall);
  const treeOfRow = (route: string, states: PageRow['states']) => treeOf(route, states, snaps[`${route}::${Size.Desktop}`]?.branches);
  const cards = flowStates({ frames: () => layout.frames, routes: () => rows.map((r) => r.route), base: () => base, synced: () => synced, account: () => account, removed: () => removed, moving: () => moving, rerun });
  onDestroy(cards.close);
  const trees = $derived(Object.fromEntries(rows.map((r) => [r.route, treeOfRow(r.route, r.states).filter((node) => !removed.includes(node.key))])));
  const withTree = $derived(rows.map((r) => r.route).filter((route) => trees[route].length > 0));
  const shownTrees = $derived(focus === null ? Object.fromEntries(open.filter((route) => trees[route]).map((route) => [route, trees[route]])) : {});
  const roomy = $derived(sectionedLayout(rows, focus === null ? cards.gates : {}, focus === null ? devices : pageDevices(focus), heights, shownTrees));
  const auto = $derived(focus === null ? roomy : { ...roomy, ...snugPage(roomy) });
  const fullNow = $derived(focus === null ? full : pageKeys(focus));
  const placed = $derived(placedFrames(auto.frames, focus === null ? boxes : {}, focus === null ? hidden : [], focus === null ? copies : [], fullNow, heights));
  const boxedBounds = $derived([...Object.values(focus === null ? boxes : {}).map((box) => ({ x: box.x, y: box.y, width: box.w, height: box.h })), ...(fullNow.length > 0 ? placed : [])].reduce<Bounds>((all, box) => unionOf(all, { x: box.x, y: box.y, width: box.width, height: box.height }), auto.bounds));
  const layout = $derived({ ...auto, frames: gesture ? placed.map((f) => (f.key === gesture!.key ? { ...f, x: gesture!.box.x, y: gesture!.box.y, width: gesture!.box.w, height: gesture!.box.h, pageHeight: gesture!.box.h } : f)) : placed, bounds: boxedBounds });
  const RECORDED_OFFSET = 700;
  let chosen = $state<DeviceMode | null>(null);
  const mode = $derived(chosen ?? (flows.some((f) => deviceOfFlow(f) === DeviceMode.Desktop) || flows.length === 0 ? DeviceMode.Desktop : DeviceMode.Phone));
  const shownFlows = $derived(flows.filter((f) => deviceOfFlow(f) === mode));
  const recorded = $derived(layoutRecorded(focus === null ? shownFlows : [], { x: layout.bounds.x, y: layout.bounds.y + layout.bounds.height + RECORDED_OFFSET }, results, marks));
  const VARIANTS_OFFSET = 700;
  const band = $derived(bandOf(layout.frames.filter((f) => f.size === Size.Desktop && !f.variant).map((f) => ({ route: f.route, target: f.target })), focus === null ? (pageVariants?.rows ?? []) : [], base, pageUrlOf, { x: layout.bounds.x, y: Math.max(layout.bounds.y + layout.bounds.height, recorded.bounds ? recorded.bounds.y + recorded.bounds.height : 0) + VARIANTS_OFFSET }));
  const openVariant = (id: string | null, route: string) => (onvariant(id, route), onopen({ route, size: Size.Desktop }));
  const pickedVariant = (card: BandCard) => openVariant(card.id, card.route);
  const bounds = $derived(band.cards.length ? unionOf(unionOf(layout.bounds, recorded.bounds), band.bounds) : unionOf(layout.bounds, recorded.bounds));
  const recordedLines = $derived(recordedArrows(recorded.cards));
  const shown = $derived(Object.fromEntries(layout.frames.filter((f) => f.variant?.url || snapFor(snaps, f.key, f.target)).map((f) => [f.key, f.variant?.url ? { url: f.variant.url, capped: f.variant.capped } : { url: snapFor(snaps, f.key, f.target)!.url, capped: snapFor(snaps, f.key, f.target)!.capped || snapFor(snaps, f.key, f.target)!.height > f.height, geometry: snapFor(snaps, f.key, f.target)!.geometry }])));
  const unrendered = $derived([...failed, ...layout.frames.filter((f) => f.variant?.kind === NodeKind.State && f.variant.way === null && !cards.isCard(f)).map((f) => f.key)]);

  const problemsOf = $derived(Object.fromEntries(siteChecks.problems(rows).map((page) => [page.route, page])));
  const checkPages = $derived(focus === null && !swarm ? rowsIn.map((row) => ({ route: row.route, target: row.dynamic ? (row.examples[0]?.path ?? null) : row.route })) : layout.frames.filter((f) => f.size === Size.Desktop && !f.variant).map((f) => ({ route: f.route, target: f.target })));

  const sourcesOf = (f: CanvasFrame): string[] => (f.size === Size.Desktop && !f.variant ? [...new Set(rows.find((r) => r.route === f.route)?.refs?.map((ref) => ref.file))] : []);

  const pathsOf = (f: CanvasFrame): string[] => (f.size === Size.Desktop && !f.variant ? [...new Set(rows.find((r) => r.route === f.route)?.refs?.map((ref) => ref.to))] : []);
  const deviceOf = (f: CanvasFrame) => (boxes[f.key] && f.width !== SIZES[f.size].width ? { w: f.width, h: f.height } : { w: SIZES[f.size].width ?? f.width, h: SIZES[f.size].height ?? f.height });
  const jobOf = (f: CanvasFrame): SnapJob => ({ key: f.key, target: f.target!, x: f.x, y: f.y, width: f.width, height: f.height, device: deviceOf(f), context: cards.contextOf(f), sources: sourcesOf(f), paths: pathsOf(f), ...extrasOf(f) });

  const WAYS: Record<string, StateWay> = { force: StateWay.Force, visit: StateWay.Visit, data: StateWay.Data };

  const extrasOf = (f: CanvasFrame): Partial<SnapJob> => (f.variant ? { state: { way: WAYS[f.variant.way!], kind: f.variant.key.split(':state:')[1] } } : { branches: f.size === Size.Desktop && focus === null });

  const retaking = new Set<string>();

  function retake(key: string, frame: HTMLIFrameElement, geometry: Geometry) {
    focus !== null && onframe(key);
    const f = layout.frames.find((one) => one.key === key);
    if (!f || f.target === null || retaking.has(key) || !retakeNeeded(snaps[key]?.geometry, geometry)) {
      return;
    }
    const job = jobOf(f);
    retaking.add(key);
    void liveSnap(frame, job)
      .then((snap) => snap && queue.adopt(job, snap))
      .finally(() => retaking.delete(key));
  }


  const wanted = (f: CanvasFrame) => f.target !== null && !cards.needsSignIn(f) && (f.variant === undefined || (f.variant.kind === NodeKind.State && f.variant.way !== null));

  $effect(() => {
    if (moving) {
      return;
    }
    queue.want(layout.frames.filter(wanted).map(jobOf), view, viewport, focus === null ? [] : pageKeys(focus));
    refreshing = queue.stale();
  });

  let seen = untrack(() => changed);

  $effect(() => {
    if (changed && changed !== seen) {
      seen = changed;
      const keys = pageKeysOf(layout.frames, changed.files);
      queue.invalidate(keys);
      refreshing = queue.stale();
      rerun(keys.filter((key) => layout.frames.some((f) => f.key === key && f.variant && cards.isCard(f))));
    }
  });

  $effect(() => () => queue.want([], view, viewport));

  const INTERACTION_QUIET_MS = 600;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let moving = $state(false);

  const stateNow = (): FlowsViewState => prunedView({ ...emptyFlowsView(), view: touched ? $state.snapshot(view) : null, devices: $state.snapshot(devices), open: $state.snapshot(open), navOpen: $state.snapshot(navOpen), removed: $state.snapshot(removed) }, rows.map((r) => r.route));

  const flushState = () => (clearTimeout(saveTimer), (saveTimer = undefined), onstate(stateNow()));

  const planSave = () => (clearTimeout(saveTimer), (saveTimer = setTimeout(flushState, SAVE_QUIET_MS)));

  $effect(() => {
    void [devices, open, navOpen, view, touched, removed];
    untrack(planSave);
  });

  onDestroy(() => {
    const moved = shell?.settleNow() ?? false;
    if (moved || saveTimer !== undefined) {
      flushState();
    }
    clearTimeout(snapTimer);
    sendSnaps();
  });

  function watch(next: CanvasView, size: Viewport, moved: boolean) {
    if (!viewChanged({ view, viewport }, { view: next, viewport: size })) {
      return;
    }
    view = next;
    touched = moved;
    viewport = size;
    queue.hold(true);
    moving = true;
    clearTimeout(quiet);
    quiet = setTimeout(() => (queue.hold(false), (moving = false)), INTERACTION_QUIET_MS);
  }
  const anchors = $derived(Object.fromEntries(layout.frames.filter((f) => f.size === Size.Desktop && !f.variant).map((f) => [f.route, snaps[f.key]?.anchors ?? []])));
  const edges = $derived(focus === null ? [...edgesOf(rows, new Set(navOpen)), ...Object.values(shownTrees).flatMap(treeEdgesOf)] : []);
  const arrows = $derived(arrowsOf(edges, layout.frames, anchors, new Set(open)));
  const active = $derived(arrows.find((arrow) => arrow.key === activeKey) ?? null);
  const ring = $derived.by(() => {
    const card = layout.frames.find((f) => (f.variant ? f.key : f.route) === active?.target && f.size === Size.Desktop);

    return card ? { x: card.x, y: card.y, w: card.width, h: card.height } : null;
  });
  const hover = hoverGrace((route) => (hovered = route));

  const watchArrow = (arrow: Arrow | null) => (activeKey = arrow?.key ?? null);
  const toggleNav = (id: string) => (navOpen = navOpen.includes(id) ? navOpen.filter((one) => one !== id) : [...navOpen, id]);
  const toggle = (route: string, size: Size) => ((devices = toggleDevice(devices, route, size)), planLayout());
  let shell = $state<{ claim: () => void; remember: () => void; focusOn: (bounds: Bounds) => void; zoomStep: (direction: 1 | -1) => void; follow: (point: Point, scale: number) => void; track: (point: Point, scale: number) => void; unfocus: () => void; fitAll: () => void; settleNow: () => boolean; fitStart: () => void }>();

  async function toggleTree(route: string) {
    if (open.includes(route)) {
      open = open.filter((one) => one !== route);
      shell?.unfocus();
      return;
    }
    shell?.remember();
    open = [...open, route];
    await tick();
    const group = groupBounds(layout.frames, route, FOCUS_REACH);
    if (group) {
      shell?.focusOn(group);
    }
  }

  async function toggleEvery() {
    open = toggleAll(open, withTree);
    await tick();
    shell?.fitAll();
  }
  const EXPAND_KEY = 'KeyE';
  const FOCUS_REACH = 2200;

  const NOTE_KEY = 'KeyN';
  let pointer = $state<{ x: number; y: number } | null>(null);

  function worldPoint(client: { x: number; y: number }, root: HTMLElement | null): { x: number; y: number } {
    const box = root?.getBoundingClientRect();

    return { x: (client.x - (box?.left ?? 0) - view.x) / view.scale, y: (client.y - (box?.top ?? 0) - view.y) / view.scale };
  }

  function addNote() {
    const root = document.querySelector<HTMLElement>('[data-testid=pages-canvas]');
    const box = root?.getBoundingClientRect();
    const at = pointer ?? { x: (box?.left ?? 0) + viewport.w / 2, y: (box?.top ?? 0) + viewport.h / 2 };
    onnotes([...notes, newNote(`n${Date.now().toString(36)}`, worldPoint(at, root))]);
  }

  let commenting = $state(false);
  let asking = $state<SnapAsk | null>(null);

  type PinTarget = { box: PinBox; label: string; url: string; route: string; fallback: string };

  const pinTargets = $derived<PinTarget[]>([
    ...recorded.cards.map((c) => ({ box: { key: `flow:${c.key}`, x: c.x, y: c.y, width: c.width, height: c.height, pageW: c.viewport.w }, label: c.label, url: c.url, route: c.url.split(/[?#]/)[0], fallback: `.feega/flows/${c.flow}.json` })),
    ...layout.frames.filter((f) => f.variant && shown[f.key]).map((f) => ({ box: { key: f.key, x: f.x, y: f.y, width: f.width, height: f.height, pageW: SIZES[f.size].width ?? f.width }, label: f.variant!.label, url: f.target ?? f.route, route: f.route, fallback: fileOf(f.route) ?? f.route }))
  ]);

  function composeSnap(key: string, rect: Rect) {
    const at = pinTargets.find((t) => t.box.key === key);
    commenting = false;
    if (!at) {
      return;
    }
    const src = elementUnder(rect, anchors[at.route] ?? []);
    asking = { target: { card: key, label: at.label, url: at.url, rect }, found: src ? sourceOfText(src) : null, fallback: at.fallback };
  }

  const SWARM_SETTLE_MS = 3000;
  const ARRIVE_MS = 500;
  const ARRIVE_TRIES = 60;
  const EDGE_SAMPLES = 40;

  function edgePoints(key: string): Point[] | null {
    const line = document.querySelector<SVGPathElement>(`[data-testid=flow-arrow][data-edge="${key}"] .line`);
    const length = line?.getTotalLength() ?? 0;
    if (!line || length === 0) {
      return null;
    }

    return Array.from({ length: EDGE_SAMPLES + 1 }, (_, i) => {
      const at = line.getPointAtLength((length * i) / EDGE_SAMPLES);

      return { x: at.x, y: at.y };
    });
  }

  const SWARM_RESTORE_MS = 1500;
  const OBSERVE_TRY_MS = 1200;
  const OBSERVE_TRIES = 10;
  let reloads = $state<Record<string, number>>({});

  const swarmFrame = (route: string, size: Size) => layout.frames.find((f) => f.route === route && f.size === size && !f.variant) ?? null;

  const swarmIframe = (route: string, size: Size) => {
    const key = swarmFrame(route, size)?.key;

    return key ? document.querySelector<HTMLIFrameElement>(`[data-testid=pages-canvas] [data-key="${key}"] iframe`) : null;
  };

  const phoneRoutes = (scenario: Scenario) => scenario.runs.filter((run) => scenario.personas.find((p) => p.id === run.persona)?.screen === Screen.Phone).flatMap((run) => run.steps.map((step) => step.route));

  const cardsOfScenario = (scenario: Scenario): CardRef[] => {
    const used = new Set(scenario.runs.flatMap((run) => run.steps.map((step) => `${step.route}|${scenario.personas.find((p) => p.id === run.persona)?.screen === Screen.Phone ? Size.Phone : Size.Desktop}`)));

    return [...used].map((one) => ({ route: one.split('|')[0], size: one.split('|')[1] as Size }));
  };

  async function prepareCards(cards: CardRef[]) {
    for (const route of new Set(cards.filter((card) => card.size === Size.Phone).map((card) => card.route))) {
      if (!shownDevices(devices, route).includes(Size.Phone)) {
        toggle(route, Size.Phone);
      }
    }
    await tick();
    const frames = cards.flatMap((card) => swarmFrame(card.route, card.size) ?? []);
    const around = frames.map((f): Bounds => ({ x: f.x, y: f.y, width: f.width, height: f.height })).reduce<Bounds | null>((all, one) => (all ? unionOf(all, one) : one), null);
    if (around) {
      shell?.focusOn(around);
    }
    await new Promise((resolve) => setTimeout(resolve, SWARM_SETTLE_MS));
  }

  const prepareSwarm = (scenario: Scenario) => prepareCards(cardsOfScenario(scenario));

  const swarmPort: SwarmPort = {
    now: () => performance.now(),
    frames(next) {
      let id = 0;
      const loop = (at: number) => (next(at), (id = requestAnimationFrame(loop)));
      id = requestAnimationFrame(loop);

      return () => cancelAnimationFrame(id);
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    box: (route, size) => swarmFrame(route, size),
    async locate(ref) {
      const frame = swarmIframe(ref.route, ref.size);

      return frame ? ((await replayOnFrame(frame, LOCATE(ref.target.text!))).rect ?? null) : null;
    },
    prepare: prepareSwarm,
    async act(ref, step) {
      const frame = swarmIframe(ref.route, ref.size);
      if (!frame) {
        return;
      }
      await replayOnFrame(frame, replayOf(step));
      const key = swarmFrame(ref.route, ref.size)?.key;
      if (step.act === Act.Click && step.to && key) {
        setTimeout(() => (reloads = { ...reloads, [key]: (reloads[key] ?? 0) + 1 }), SWARM_RESTORE_MS);
      }
    }
  };

  const restoreCard = (card: CardRef) => {
    const key = swarmFrame(card.route, card.size)?.key;
    if (key) {
      reloads = { ...reloads, [key]: (reloads[key] ?? 0) + 1 };
    }
  };

  let cameraMode = $state(CameraMode.Off);
  const turnCamera = (event: CameraEvent) => (cameraMode = nextMode(cameraMode, event));

  function focusPersona(id: string) {
    const point = swarmNow.cursors.find((cursor) => cursor.persona.id === id)?.point;
    const start = live.startOf(id);
    const frame = start ? swarmFrame(start.route, start.size) : null;
    const target = point ?? (frame ? { x: frame.x + frame.width / 2, y: frame.y + frame.height / 3 } : null);
    if (!target) {
      return;
    }
    turnCamera(CameraEvent.Focus);
    shell?.follow(target, SWARM_ZOOM);
    turnCamera(CameraEvent.Focused);
  }

  const livePort: LivePort = {
    now: () => performance.now(),
    frames: swarmPort.frames,
    sleep: swarmPort.sleep,
    box: swarmFrame,
    boxes: () => layout.frames.map((f) => ({ x: f.x, y: f.y, width: f.width, height: f.height })),
    camera: () => cameraMode,
    async prepare(personas) {
      await prepareCards(personas.map((persona) => ({ route: persona.start.split('?')[0], size: persona.screen === Screen.Phone ? Size.Phone : Size.Desktop })));
      const first = swarmFrame(personas[0].start.split('?')[0], personas[0].screen === Screen.Phone ? Size.Phone : Size.Desktop);
      if (first && movesCamera(cameraMode)) {
        shell?.follow({ x: first.x + first.width / 2, y: first.y + first.height / 3 }, SWARM_ZOOM);
      }
    },
    async observe(card) {
      const frame = swarmIframe(card.route, card.size);
      if (!frame) {
        return null;
      }
      const began = performance.now();
      let seen = await replayOnFrame(frame, OBSERVE, OBSERVE_TRY_MS);
      for (let tries = 1; !seen.ok && tries < OBSERVE_TRIES; tries++) {
        await swarmPort.sleep(OBSERVE_TRY_MS);
        seen = await replayOnFrame(frame, OBSERVE, OBSERVE_TRY_MS);
      }

      return { loadMs: Math.round(performance.now() - began), url: seen.url ?? '', title: seen.title ?? '', text: seen.text ?? '', elements: (seen.elements ?? []) as Observation['elements'], screenshot: await shotOf(frame) };
    },
    async act(card, move) {
      const frame = swarmIframe(card.route, card.size);
      const answer = frame ? await replayOnFrame(frame, moveStep(move)) : null;

      return answer?.ok ? { ok: true } : { ok: false, error: answer?.error ?? 'That did nothing on the page. The element may be hidden or not clickable.' };
    },
    follow: (point) => shell?.follow(point, SWARM_ZOOM),
    restore: restoreCard,
    async ensure(card, from) {
      if (card.size === Size.Phone && !shownDevices(devices, card.route).includes(Size.Phone) && swarmFrame(card.route, Size.Desktop)) {
        toggle(card.route, Size.Phone);
      }
      if (!swarmFrame(card.route, card.size) && !rows.some((row) => row.route === card.route)) {
        reached = [...reached, { route: card.route, from: from.route }];
      }
      await tick();

      return swarmFrame(card.route, card.size);
    },
    async ready(card) {
      for (let tries = 0; tries < ARRIVE_TRIES && !swarmIframe(card.route, card.size); tries++) {
        await swarmPort.sleep(ARRIVE_MS);
      }

      return swarmIframe(card.route, card.size) !== null;
    },
    pin: (cards) => (pinned = cards.flatMap((card) => swarmFrame(card.route, card.size)?.key ?? [])),
    edge: (from, to) => edgePoints(`${from}>${to}`),
    track: (point) => shell?.track(point, SWARM_ZOOM),
    done: (result) => swarmLink?.finish(result)
  };

  const AGENT_SIDE_PX = 28;
  const AGENT_TOP_PX = 48;
  let agentCursors = $state.raw<AgentCursorView[]>([]);

  const agentFrames = (route: string | undefined) => {
    const desk = layout.frames.filter((f) => f.size === Size.Desktop && !f.variant);

    return route ? desk.filter((f) => f.route === route) : [...desk.filter((f) => f.route === currentRoute), ...desk.filter((f) => f.route !== currentRoute)];
  };

  async function agentWhere(spot: Spot) {
    const frames = agentFrames(spot.route);
    const selector = targetSelector(spot);
    for (const box of frames) {
      const iframe = selector ? swarmIframe(box.route, box.size) : null;
      const rect = iframe ? (await replayOnFrame(iframe, LOCATE_SELECTOR(selector!))).rect : undefined;
      if (rect) {
        return { x: box.x + rect.x + rect.w / 2, y: box.y + rect.y + rect.h / 2 };
      }
    }
    const side = frames[0];

    return side ? { x: side.x + side.width + AGENT_SIDE_PX, y: side.y + AGENT_TOP_PX } : null;
  }

  $effect(() => {
    const heard = spots.list;
    let current = true;
    void untrack(() => placeSpots(heard, agentWhere, (agent) => whoIs(agent, roster.defs), (seed) => lookBook.lookOf(seed).color)).then((placed) => current && (agentCursors = placed));

    return () => (current = false);
  });

  const scripted = swarmRun(swarmPort);
  const live = swarmLive(livePort);
  let liveOn = $state(false);
  const swarmNow = $derived(liveOn ? live : scripted);
  const swarming = $derived(swarmNow.phase === RunPhase.Preparing || swarmNow.phase === RunPhase.Running);
  const staticRoutes = $derived(rows.filter((row) => !row.dynamic && !isErrorPage(row.route)).map((row) => row.route).sort((a, b) => Number(b === '/') - Number(a === '/')));

  function stopSwarm() {
    cameraMode = CameraMode.Off;
    swarmLink?.stop();
    swarmNow.stop();
  }

  function startLive(goals: GoalRow[], start: string, pilot: PilotKind) {
    const personas: LivePersona[] = personasOf(goals, start);
    if (personas.length === 0) {
      return;
    }
    liveOn = true;
    reached = [];
    scripted.stop();
    const allowed = (url: string) => allowedOrigin(url, new URL(start, base).href);
    if (pilot === PilotKind.Agent && swarmLink) {
      swarmLink.begin(personas);
    }
    void live.start(personas, pilot === PilotKind.Agent && swarmLink ? swarmLink.pilot : stubPilot(), allowed);
  }

  function replaySaved() {
    liveOn = false;
    swarm && void scripted.start(swarm);
  }

  let lastSummary: unknown = null;
  $effect(() => {
    const summary = swarmNow.phase === RunPhase.Done ? swarmNow.summary : null;
    if (summary && summary !== lastSummary) {
      lastSummary = summary;
      dock.record(runOf(summary, Date.now()));
    }
  });

  const fixSwarm = (finding: Parameters<typeof swarmFixPrompt>[0]) => onask(swarmFixPrompt(finding, fileOf(finding.route)));

  $effect(() =>
    dock.attach({
      get routes() {
        return staticRoutes;
      },
      get canReplay() {
        return swarm !== null;
      },
      get phase() {
        return swarmNow.phase;
      },
      get summary() {
        return swarmNow.summary;
      },
      get cursors() {
        return swarmNow.cursors;
      },
      start: startLive,
      stop: stopSwarm,
      replay: replaySaved,
      focus: focusPersona,
      fix: fixSwarm
    })
  );

  const openRecorded = (route: string) => onopen({ route, size: Size.Desktop });

  function ondblclick(e: MouseEvent) {
    const root = document.querySelector<HTMLElement>('[data-testid=pages-canvas]');
    if (root && e.target instanceof Element && (e.target === root || e.target.classList.contains('world'))) {
      pointer = { x: e.clientX, y: e.clientY };
      addNote();
    }
  }

  let landed: FlowsFocus | null = null;

  async function land(target: FlowsFocus) {
    const treeRoute = target.kind === FocusKind.Card && !target.key.startsWith('flow:') ? target.key.split('::')[0] : null;
    if (treeRoute !== null && !open.includes(treeRoute)) {
      open = [...open, treeRoute];
    }
    await tick();
    const found = landingOf(target, { frames: layout.frames, recorded: recorded.cards, edges });
    if (!found || !shell) {
      return;
    }
    landed = target;
    if (found.expand && !navOpen.includes(found.expand)) {
      navOpen = [...navOpen, found.expand];
      await tick();
    }
    shell.focusOn(found.bounds);
    activeKey = found.arrow;
  }

  $effect(() => {
    const target = landOn;
    const waiting = recorded.cards.length + layout.frames.length;
    if (target && target !== landed && waiting > 0) {
      untrack(() => void land(target));
    }
  });

  function heardCard(event: MessageEvent) {
    const playWindow = document.querySelector<HTMLIFrameElement>('[data-testid=play-frame]')?.contentWindow;
    if (playing && event.source === playWindow && document.querySelector('[data-testid=play-view][data-full=true]') === null && event.data?.type === KEY && event.data.code === 'Escape') {
      playing = null;
      return;
    }
    const cards = [...document.querySelectorAll<HTMLIFrameElement>('[data-testid=pages-canvas] iframe')].flatMap((frame) => (frame.contentWindow ? [frame.contentWindow] : []));
    const paths = frameIsExternal(event.origin) ? null : cardLinks(event, cards);
    if (paths) {
      onlinks(paths);
    }
  }


  const LAYOUT_QUIET_MS = 300;
  const DRAG_THRESHOLD_PX = 3;
  const PLUS_RANGE_PX = 60;
  const PLUS_PULL_PX = 6;
  const PLUS_EASE = 0.2;
  const HANDLES = [Handle.NorthWest, Handle.North, Handle.NorthEast, Handle.East, Handle.SouthEast, Handle.South, Handle.SouthWest, Handle.West];
  let layoutTimer: ReturnType<typeof setTimeout> | undefined;

  const planLayout = () => (clearTimeout(layoutTimer), (layoutTimer = setTimeout(() => onlayout(layoutOf($state.snapshot(boxes), $state.snapshot(devices), $state.snapshot(hidden), $state.snapshot(copies), $state.snapshot(full))), LAYOUT_QUIET_MS)));

  $effect(() => {
    const incoming = layoutIn;
    untrack(() => {
      if (isEmptyLayout(incoming)) {
        return;
      }
      boxes = incoming.boxes;
      hidden = incoming.hidden;
      copies = incoming.copies;
      full = incoming.full;
      if (Object.keys(incoming.devices).length > 0) {
        devices = incoming.devices as Devices;
      }
    });
  });

  let seenResets = untrack(() => layoutResets);

  $effect(() => {
    if (layoutResets !== seenResets) {
      seenResets = layoutResets;
      untrack(() => ((boxes = {}), (hidden = []), (copies = []), (full = [])));
    }
  });

  function resetLayout() {
    boxes = {};
    hidden = [];
    copies = [];
    full = [];
    planLayout();
  }

  const pageFrames = $derived(layout.frames.filter(isPage));
  const cardFrames = $derived(layout.frames.filter(cards.isCard));
  const pickedFrame = $derived(selected ? (cardFrames.find((f) => f.key === selected) ?? null) : null);

  $effect(() => {
    viewFacts.set(WhereField.Frame, pickedFrame?.route ?? null);
    viewFacts.set(WhereField.Device, pickedFrame?.size ?? null);

    return () => (viewFacts.set(WhereField.Frame, null), viewFacts.set(WhereField.Device, null));
  });

  $effect(() => {
    void selected;
    untrack(() => (menuOpen = false));
  });

  $effect(() => {
    if (selected && !pickedFrame) {
      selected = null;
    }
  });

  function track(frame: CanvasFrame, kind: GestureKind, start: PointerEvent, handle: Handle | null) {
    const from = { x: start.clientX, y: start.clientY };
    const origin = boxOfFrame(frame);
    const key = frame.key;
    shell?.claim();
    const move = (e: PointerEvent) => {
      if (!gesture && Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_THRESHOLD_PX) {
        return;
      }
      const dx = (e.clientX - from.x) / view.scale;
      const dy = (e.clientY - from.y) / view.scale;
      gesture = { key, kind, box: handle ? resizedBox(origin, handle, dx, dy) : movedBox(origin, dx, dy) };
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!gesture) {
        return;
      }
      const resized = kind === GestureKind.Resize;
      const kept = full.includes(key) && !resized ? { ...gesture.box, h: restHeight(key, boxes, auto.frames) } : gesture.box;
      boxes = { ...boxes, [key]: kept };
      full = full.filter((one) => one !== key || !resized);
      gesture = null;
      if (resized) {
        queue.invalidate([key]);
      }
      planLayout();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  function pressFrame(frame: CanvasFrame, e: PointerEvent) {
    if (e.button !== 0 || !isPage(frame)) {
      return;
    }
    selected = frame.key;
    if (focus === null) {
      track(frame, GestureKind.Move, e, null);
    }
  }

  function toggleFull(frame: CanvasFrame) {
    full = full.includes(frame.key) ? full.filter((key) => key !== frame.key) : [...full, frame.key];
    planLayout();
  }

  function pressHandle(frame: CanvasFrame, handle: Handle, e: PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    track(frame, GestureKind.Resize, e, handle);
  }

  function addDevice(frame: CanvasFrame, size: Size) {
    const key = deviceKey(frame.route, copies);
    const box = freeBox(boxOfFrame(frame), presetOf(size), pageFrames.map(boxOfFrame));
    copies = [...copies, key];
    boxes = { ...boxes, [key]: box };
    selected = key;
    queue.invalidate([key]);
    planLayout();
  }

  function rerun(keys: string[]) {
    keys.forEach(cards.reset);
    reloads = { ...reloads, ...Object.fromEntries(keys.map((key) => [key, (reloads[key] ?? 0) + 1])) };
  }

  function removeCard(key: string) {
    removed = [...removed, key];
    selected = selected === key ? null : selected;
  }

  function updateFlow(frame: CanvasFrame) {
    queue.invalidate([frameKey(frame.route, Size.Desktop)]);
    rerun([frame.key]);
  }

  function showBroken() {
    const first = layout.frames.find((f) => f.key === cards.broken[0]);
    if (first) {
      shell?.focusOn({ x: first.x, y: first.y, width: first.width, height: first.height });
    }
  }

  function removeFrame(frame: CanvasFrame) {
    selected = null;
    if (isCopy(frame.key)) {
      copies = copies.filter((key) => key !== frame.key);
    } else if (frame.key === frameKey(frame.route, Size.Desktop)) {
      hidden = [...hidden, frame.key];
    } else {
      devices = toggleDevice(devices, frame.route, frame.size);
    }
    const { [frame.key]: _gone, ...rest } = boxes;
    boxes = rest;
    planLayout();
  }

  const sizeLabel = (box: FrameBox) => `${Math.round(box.w)} × ${Math.round(box.h)}`;

  const PLUS_GAP_PX = 14;
  const PLUS_SIZE_PX = 28;

  let waitingVariant = $state<{ name: string; route: string; box: FrameBox } | null>(null);

  function addVariant(frame: CanvasFrame) {
    const name = nextName(pageVariants?.rows ?? []);
    const box = freeBox(boxOfFrame(frame), { w: frame.width, h: frame.height }, pageFrames.map(boxOfFrame));
    waitingVariant = { name, route: frame.route, box };
    onnewvariant(name, frame.route);
  }

  $effect(() => {
    const waiting = waitingVariant;
    const made = waiting && pageVariants?.rows.find((row) => row.name === waiting.name && row.routes.includes(waiting.route));
    if (!waiting || !made) {
      return;
    }
    untrack(() => {
      const key = variantKey(waiting.route, made.id);
      copies = [...copies, key];
      boxes = { ...boxes, [key]: waiting.box };
      selected = key;
      waitingVariant = null;
      planLayout();
    });
  });

  const MENU_ITEMS = [
    { id: 'tablet', label: 'Tablet view' },
    { id: 'phone', label: 'Phone view' },
    { id: 'desktop', label: 'Desktop view' },
    { id: 'variant', label: 'New variant' }
  ];

  const menuItemsFor = (frame: CanvasFrame) => MENU_ITEMS.filter((item) => (item.id !== 'desktop' || sizeOfBox(boxOfFrame(frame)) !== Size.Desktop) && (item.id !== 'variant' || pageVariants?.supported === true));

  function chooseItem(frame: CanvasFrame, id: string) {
    menuOpen = false;
    if (id === 'full') {
      toggleFull(frame);
      return;
    }
    if (id === 'variant') {
      addVariant(frame);
      return;
    }
    if (id === 'delete') {
      removeFrame(frame);
      return;
    }
    addDevice(frame, id as Size);
  }

  let plusEl = $state<HTMLElement | null>(null);

  $effect(() => {
    const el = plusEl;
    if (!el) {
      return;
    }
    let pull = { x: 0, y: 0 };
    let id = 0;
    const tick = () => {
      const box = el.parentElement!.getBoundingClientRect();
      const centre = { x: box.right + PLUS_GAP_PX + PLUS_SIZE_PX / 2, y: box.top + box.height / 2 };
      const at = untrack(() => pointer);
      const dx = at ? at.x - centre.x : 0;
      const dy = at ? at.y - centre.y : 0;
      const away = Math.hypot(dx, dy);
      const strength = at && away > 0 && away < PLUS_RANGE_PX ? Math.min(PLUS_PULL_PX, away * 0.25) : 0;
      const goal = strength === 0 ? { x: 0, y: 0 } : { x: (dx / away) * strength, y: (dy / away) * strength };
      pull = { x: pull.x + (goal.x - pull.x) * PLUS_EASE, y: pull.y + (goal.y - pull.y) * PLUS_EASE };
      el.style.transform = `translate(${pull.x / view.scale}px, ${pull.y / view.scale}px)`;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(id);
  });

  function onpointerdown(e: PointerEvent) {
    if (!(e.target instanceof Element && e.target.closest('.frame-menu, .plus'))) {
      menuOpen = false;
    }
    const root = document.querySelector<HTMLElement>('[data-testid=pages-canvas]');
    if (e.target === root || (e.target instanceof Element && e.target.classList.contains('world'))) {
      selected = null;
    }
  }

  function closeOrDeselect() {
    if (playing) {
      playing = null;
      return;
    }
    if (menuOpen) {
      menuOpen = false;
      return;
    }
    if (picks.clear()) {
      return;
    }
    if (selected) {
      selected = null;
      return;
    }
    onclose();
  }


  const PAGE_PICK_WAIT_MS = 6000;
  const bridge = cardBridge({
    timeoutMs: untrack(() => (focus === null ? undefined : PAGE_PICK_WAIT_MS)),
    frames: () => [...document.querySelectorAll<HTMLIFrameElement>('[data-testid=pages-canvas] [data-key] iframe[data-ready=true]')].flatMap((el) => (el.contentWindow && el.src ? [{ card: el.closest('[data-key]')!.getAttribute('data-key')!, win: el.contentWindow, origin: new URL(el.src).origin }] : [])),
    listen: (handler) => {
      const heard = (e: MessageEvent) => handler(e);
      window.addEventListener('message', heard);

      return () => window.removeEventListener('message', heard);
    }
  });
  const picks = flowPicks({ at: bridge.at, follow: bridge.follow });
  bridge.onmoved(picks.moved);
  onDestroy(bridge.close);

  const pickedCard = $derived(cardFrames.find((f) => f.key === picks.list[0]?.card) ?? null);
  const pickBoxes = $derived(pickedCard ? picks.list.map((one) => ({ id: slotOf(one.pick), pick: one.pick, box: worldRect(pickedCard, one.pick.rect) })) : []);

  let aimed = $state<{ card: string; pick: Pick } | null>(null);
  let aiming = false;
  const aimedCard = $derived(aimed ? (cardFrames.find((f) => f.key === aimed!.card) ?? null) : null);
  const aimedBox = $derived(aimed && aimedCard && !pickBoxes.some((one) => one.id === slotOf(aimed!.pick)) ? worldRect(aimedCard, aimed.pick.rect) : null);

  const layerFrame = $derived(cardFrames.find((f) => f.key === (picks.list[0]?.card ?? (focus === null ? '' : focusedKey(focus, selected)))) ?? null);
  const layerBox = $derived(focus !== null && layerHover && layerFrame && !pickBoxes.some((one) => one.id === slotOf(layerHover!)) ? worldRect(layerFrame, layerHover.rect) : null);

  async function aim(frame: CanvasFrame, e: PointerEvent) {
    if (aiming || e.buttons !== 0 || !cards.isCard(frame) || cards.holdBack(frame) || !bridge.ready(frame.key)) {
      return;
    }
    aiming = true;
    const point = pointInCard({ x: e.clientX, y: e.clientY }, (e.currentTarget as HTMLElement).getBoundingClientRect(), frame.width);
    const found = await bridge.at(frame.key, point);
    aiming = false;
    aimed = isElement(found) ? { card: frame.key, pick: found } : null;
  }
  const askContext = $derived(pickedCard ? askViewOf(picks.list.map((one) => one.pick), { route: pickedCard.route, width: pickedCard.width, size: pickedCard.size }) : null);

  $effect(() => {
    const card = selected;
    untrack(() => picks.list.some((one) => one.card !== card) && picks.clear());
  });

  $effect(() => onselect(askContext));

  let seenCurrent: Pick | null = null;

  $effect(() => {
    const now = current;
    untrack(() => {
      const before = seenCurrent;
      seenCurrent = now;
      if (focus === null) {
        return;
      }
      if (now === null) {
        before !== null && picks.clear();
        return;
      }
      const first = picks.list[0];
      if (!first || slotOf(first.pick) !== slotOf(now)) {
        picks.adopt([{ card: first?.card ?? focusedKey(focus, selected), pick: now }]);
      }
    });
  });

  let framedFor = untrack(() => focus);

  $effect(() => {
    const now = focus;
    if (now === framedFor) {
      return;
    }
    framedFor = now;
    untrack(async () => {
      selected = null;
      picks.clear();
      if (now !== null) {
        await tick();
        shell?.fitStart();
      }
    });
  });

  $effect(() => {
    const first = picks.list[0];
    untrack(() => focus !== null && onpick(first?.pick ?? null, first?.card ?? null));
  });

  const pickIn = (frame: CanvasFrame, e: MouseEvent, mode: PickMode): Promise<boolean> =>
    picks.choose(frame.key, pointInCard({ x: e.clientX, y: e.clientY }, (e.currentTarget as HTMLElement).getBoundingClientRect(), frame.width), mode);

  async function clicked(frame: CanvasFrame, e: MouseEvent) {
    if (heldClick) {
      return;
    }
    if (!cards.isCard(frame)) {
      openFrame(frame);
      return;
    }
    if (cards.holdBack(frame)) {
      return;
    }
    selected = frame.key;
    const found = await pickIn(frame, e, e.shiftKey ? PickMode.Toggle : PickMode.Replace);
    if (!found && !e.shiftKey) {
      picks.clear();
    }
  }

  async function menued(frame: CanvasFrame, e: MouseEvent) {
    if (!cards.isCard(frame) || cards.holdBack(frame)) {
      return;
    }
    const at = { x: e.clientX, y: e.clientY };
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    e.preventDefault();
    selected = frame.key;
    if (await picks.choose(frame.key, pointInCard(at, box, frame.width), PickMode.Replace)) {
      onmenu(picks.list[0].pick, at);
    }
  }

  async function doubled(frame: CanvasFrame, e: MouseEvent) {
    if (!cards.isCard(frame) || cards.holdBack(frame)) {
      openFrame(frame);
      return;
    }
    const at = pointInCard({ x: e.clientX, y: e.clientY }, (e.currentTarget as HTMLElement).getBoundingClientRect(), frame.width);
    if (!(await picks.choose(frame.key, at, e.shiftKey ? PickMode.Add : PickMode.Replace))) {
      openFrame(frame);
      return;
    }
    if (focus !== null) {
      selected = frame.key;
      await tick();
      onedit(at);
    }
  }

  type Reorder = { frame: CanvasFrame; box: DOMRect; pick: Pick; active: boolean };

  const DRAG_SLOP_PX = 6;
  let reorder: Reorder | null = null;
  let dragStart: Point = { x: 0, y: 0 };
  let heldClick = false;
  let drop = $state<{ card: string; drop: Drop } | null>(null);

  const insidePick = (at: Point, rect: Pick['rect']) => at.x >= rect.x && at.x <= rect.x + rect.width && at.y >= rect.y && at.y <= rect.y + rect.height;

  function pressElement(frame: CanvasFrame, e: PointerEvent) {
    const first = picks.list[0];
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (focus === null || e.button !== 0 || picks.list.length !== 1 || first.card !== frame.key) {
      return;
    }
    dragStart = pointInCard({ x: e.clientX, y: e.clientY }, box, frame.width);
    if (!insidePick(dragStart, first.pick.rect)) {
      return;
    }
    reorder = { frame, box, pick: first.pick, active: false };
    window.addEventListener('pointermove', dragElement);
    window.addEventListener('pointerup', dropElement, { once: true });
  }

  async function dragElement(e: PointerEvent) {
    if (!reorder) {
      return;
    }
    const at = pointInCard({ x: e.clientX, y: e.clientY }, reorder.box, reorder.frame.width);
    if (!reorder.active && Math.hypot(at.x - dragStart.x, at.y - dragStart.y) < DRAG_SLOP_PX) {
      return;
    }
    reorder.active = true;
    const target = await bridge.at(reorder.frame.key, at);
    const found = reorder && isElement(target) ? dropOf(reorder.pick, target, at) : null;
    drop = found && reorder ? { card: reorder.frame.key, drop: found } : null;
  }

  function dropElement() {
    window.removeEventListener('pointermove', dragElement);
    const done = reorder?.active ? drop : null;
    const dragged = reorder?.active ?? false;
    const pick = reorder?.pick;
    reorder = null;
    drop = null;
    if (!dragged) {
      return;
    }
    heldClick = true;
    setTimeout(() => (heldClick = false));
    done && pick && ondrop(pick, done.drop);
  }

  const dropCard = $derived(drop ? (cardFrames.find((f) => f.key === drop!.card) ?? null) : null);
  const dropBox = $derived(drop && dropCard ? worldRect(dropCard, { x: drop.drop.line.x, y: drop.drop.line.y, width: drop.drop.line.w, height: drop.drop.line.h }) : null);

  onDestroy(() => (window.removeEventListener('pointermove', dragElement), window.removeEventListener('pointerup', dropElement)));

  const COMMENT_KEY = 'KeyC';
  const DELETE_CODES = ['Delete', 'Backspace'];

  const DEVICE_ICON: Partial<Record<Size, typeof Monitor>> = { [Size.Tablet]: Tablet, [Size.Phone]: Smartphone };
  const togglePlay = () => (playing = playing === null ? focusedKey(focus!, selected) : null);

  function onkeydown(e: KeyboardEvent) {
    if (focus !== null && e.code === PLAY_KEY && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target as HTMLElement | null)) {
      togglePlay();
      return;
    }
    if (DELETE_CODES.includes(e.code) && pickedFrame && !isTyping(e.target as HTMLElement | null)) {
      e.preventDefault();
      pickedFrame.variant ? removeCard(pickedFrame.key) : removeFrame(pickedFrame);
      return;
    }
    if (e.code === COMMENT_KEY && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target as HTMLElement | null)) {
      commenting = !commenting;
      return;
    }
    if (e.code === NOTE_KEY && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target as HTMLElement | null)) {
      addNote();
      return;
    }
    if (e.code === EXPAND_KEY && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target as HTMLElement | null)) {
      toggleEvery();
    }
  }
  const HOVER_LIVE_MS = 150;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;

  function hoverFrame(frame: CanvasFrame | null) {
    if (!frame) {
      clearTimeout(hoverTimer);
      aimed = null;
      hover.leave();
      return;
    }
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => (hoverKey = frame.key), HOVER_LIVE_MS);
    hover.enter(frame.route);
  }
  const playFrame = $derived(playing === null ? null : (layout.frames.find((f) => f.key === playing) ?? null));
  const NEXT_FRAME_PEEK = 0.25;
  const TOP_MARGIN_PX = 40;
  const PANE_RATIO = 0.6;
  const topOf = (all: Bounds): Bounds => {
    const desk = deskOf(focus!);
    const next = layout.frames.filter((f) => f.route === focus && f.x > (desk?.x ?? 0)).sort((x, y) => x.x - y.x)[0];
    if (!desk) {
      return all;
    }
    const width = next ? next.x - desk.x + next.width * NEXT_FRAME_PEEK : desk.width;

    return { x: desk.x, y: desk.y - TOP_MARGIN_PX, width, height: width * PANE_RATIO };
  };
  const fileOf = (route: string) => rows.find((r) => r.route === route)?.file ?? null;
  const currentRoute = $derived(rows.find((r) => r.current)?.route ?? null);

  const dimsOf = (f: CanvasFrame) => (f.variant ? f.variant.label : `${SIZES[sizeOfBox({ w: f.width, h: f.height }) ?? f.size].label} · ${f.width} × ${f.pageHeight}`);
  const deskOf = (route: string) => layout.frames.find((f) => f.route === route && f.size === Size.Desktop && !f.variant);
  const frameTitle = (f: CanvasFrame) => ((sizeOfBox(boxOfFrame(f)) ?? f.size) === Size.Desktop && !f.variant ? '' : dimsOf(f));

  const noteOf = (f: CanvasFrame) => (f.variant?.way === null && f.variant.kind === NodeKind.State ? 'Cannot be shown from code' : 'Loading');

  const hitOf = (f: CanvasFrame) => ({
    label: `Select ${f.target ?? f.route} at ${SIZES[f.size].label}`,
    title: f.target === null ? 'Dynamic route: type a value to open it' : `Select ${f.target}. Double-click to edit it`,
    enabled: f.target !== null && !cards.needsSignIn(f)
  });

  const variantNameOf = (key: string) => pageVariants?.rows.find((row) => row.id === variantIdOf(key))?.name ?? 'variant';

  function openFrame(frame: CanvasFrame) {
    const id = variantIdOf(frame.key);
    if (id !== null && pageVariants?.rows.some((row) => row.id === id)) {
      openVariant(id, frame.route);
      return;
    }
    const target = openOf({ ...frame, size: sizeOfBox(boxOfFrame(frame)) ?? frame.size });
    if (target) {
      onopen(target);
    }
  }
</script>

<svelte:window {onkeydown} {ondblclick} {onpointerdown} onmessage={heardCard} onpointermove={(e) => (pointer = { x: e.clientX, y: e.clientY })} />

<CanvasShell
  zoomControls={ZoomControls.Hidden}
  bind:this={shell}
  frames={layout.frames}
  {bounds}
  startBounds={focus === null ? startBoundsOf(bounds, recorded.bounds) : topOf(bounds)}
  liveOnly={focus === null ? null : liveKeys(focus, selected, hoverKey)}
  label="Flows"
  frameLabels="hover"
  testid="pages-canvas"
  frameLabel={frameTitle}
  titleRow={focus === null ? undefined : deviceRow}
  snapshots={shown}
  srcOf={cards.srcOf}
  nameOf={cards.nameOf}
  holdBack={cards.holdBack}
  pinned={selected ? [...pinned, selected] : pinned}
  adaptive
  minLiveWidth={FLOWS_MIN_LIVE_WIDTH}
  {unrendered}
  {refreshing}
  startView={restored.view}
  onview={watch}
  {hitOf}
  onopen={clicked}
  onmenu={menued}
  ondblopen={doubled}
  onlabeldown={pressFrame}
  onclose={closeOrDeselect}
  onpress={pressElement}
  onheight={grew}
  onhover={hoverFrame}
  onaim={aim}
  onuser={() => turnCamera(CameraEvent.Gesture)}
  onpaint={retake}
  reload={reloads}
>
  {#snippet world()}
    <SectionLabels sections={auto.sections} login={auto.login} />
    <RecordedFlows cards={recorded.cards} rows={recorded.rows} {replaying} onopen={openRecorded} {onreplay} {onsignin} {signinIcon} />
    <StickyNotes notes={focus === null ? notes : []} scale={view.scale} onchange={onnotes} />
    <VariantBand cards={band.cards} active={pageVariants?.active ?? null} onpick={pickedVariant} />
    {#each focus === null ? layout.rows : [] as row (row.route)}
      <h2 class="row-label" class:on={row.route === currentRoute} style={`left:${deskOf(row.route)?.x ?? row.x}px;top:${deskOf(row.route)?.y ?? row.y + FLOW_ROW_HEAD}px;width:${deskOf(row.route)?.width ?? 0}px`} data-testid="canvas-row" onpointerdown={(e) => (e.target === e.currentTarget || (e.target as Element).closest('.name')) && deskOf(row.route) && pressFrame(deskOf(row.route)!, e)} onmouseenter={() => hover.enter(row.route)} onmouseleave={() => hover.leave()}>{#if row.dynamic && (rows.find((r) => r.route === row.route)?.examples.length ?? 0) > 0}<ExamplePicker examples={rows.find((r) => r.route === row.route)!.examples} onpick={(path) => onexample(row.route, path)} />{:else}<button type="button" class="name" data-testid="canvas-row-name" title={deskOf(row.route) ? dimsOf(deskOf(row.route)!) : row.route}>{externalLabel(row.route)}</button>{/if}{#if isExternal(row.route)}<span class="tag" data-testid="canvas-external" title="A web page from outside this project">external</span>{/if}{#if details && problemsOf[row.route]}<IssueBadge problems={problemsOf[row.route]} />{/if}{#if details && chipOf(trees[row.route]) !== null}<button type="button" class="chip" class:on={open.includes(row.route)} data-testid="canvas-chip" title="Show what this page can become" onclick={() => toggleTree(row.route)}>{chipOf(trees[row.route])}</button>{/if}{#if row.dynamic && (rows.find((r) => r.route === row.route)?.examples.length ?? 0) === 0}<span class="tag" data-testid="canvas-example">dynamic</span>{/if}</h2>
    {/each}
  {/snippet}
  {#snippet overlay()}
    <PinLayer boxes={pinTargets.map((t) => t.box)} {threads} {commenting} active={activePin} oncompose={composeSnap} {onpin} />
    <FlowArrows lit={swarmNow.lit} scale={view.scale} arrows={[...arrows, ...recordedLines]} {active} {ring} quiet={open.length > 0} onhover={watchArrow} ontoggle={toggleNav} />
    {#each layout.frames.filter((f) => f.variant && cards.reachOf(f.key)?.reach === Reach.Broken) as f (f.key)}
      <CardNotice kind={NoticeKind.Broken} box={f} text={alertText(cards.reachOf(f.key)!.failure!)} onupdate={() => updateFlow(f)} onremove={() => removeCard(f.key)} />
    {/each}
    {#each layout.frames.filter(cards.needsSignIn) as f (f.key)}
      <CardNotice kind={NoticeKind.SignIn} box={f} text={f.variant ? f.variant.label : 'After login'} {onsignin} />
    {/each}
    {#if swarm === null}<CheckMarkers frames={pageFrames} {fileOf} {onask} />{/if}
    <AgentCursors cursors={agentCursors} clock={spots.clock} zoomed />
    <SwarmLayer cursors={swarmNow.cursors} notes={swarmNow.notes} trails={liveOn ? live.trails : []} boxOf={swarmFrame} onfocus={focusPersona} />
    {#each pickBoxes as one (one.id)}
      <div class="pick outline picked" data-testid="pick-outline" style={`left:${one.box.x}px;top:${one.box.y}px;width:${one.box.width}px;height:${one.box.height}px`}><div class="tags"><span class="label"><Breadcrumb pick={one.pick} onselect={() => undefined} compact /></span></div></div>
    {/each}
    {#if dropBox}<div class="pick drop" data-testid="drop-line" style={`left:${dropBox.x}px;top:${dropBox.y}px;width:${dropBox.width}px;height:${dropBox.height}px`}></div>{/if}
    {#if layerBox}<div class="pick aimed outline hover" style={`left:${layerBox.x}px;top:${layerBox.y}px;width:${layerBox.width}px;height:${layerBox.height}px`}></div>{/if}
    {#if aimedBox}<div class="pick aimed" data-testid="hover-outline" style={`left:${aimedBox.x}px;top:${aimedBox.y}px;width:${aimedBox.width}px;height:${aimedBox.height}px`}></div>{/if}
    <div class="frame-tools" data-testid="frame-tools">
      {#each pageFrames.filter((f) => f.target !== null && (f.key === selected || isCopy(f.key))) as f (f.key)}
        <div class="slot" class:picked={f.key === selected} style={`left:${f.x}px;top:${f.y}px;width:${f.width}px;height:${f.height}px`} data-testid="frame-slot" data-key={f.key}>
          {#if variantIdOf(f.key) !== null}<span class="copy-tag" data-testid="frame-copy-tag">{externalLabel(f.route)}<em>{variantNameOf(f.key)}</em></span>{/if}
          {#if f.key === selected && focus === null}
            <div class="outline" data-testid="frame-outline"></div>
            {#each focus === null ? HANDLES : [] as handle (handle)}
              <span class={`handle h-${handle}`} data-testid="frame-handle" data-handle={handle} onpointerdown={(e) => pressHandle(f, handle, e)} ondblclick={() => handle === Handle.South && toggleFull(f)}></span>
            {/each}
            {#if gesture?.kind === GestureKind.Resize}
              <span class="dims" data-testid="frame-dims">{sizeLabel(gesture.box)}</span>
            {:else if focus === null}
              <button type="button" class="edit" data-testid="frame-edit" onpointerdown={(e) => e.stopPropagation()} onclick={() => openFrame(f)}>Edit</button>
              <button type="button" class="plus" bind:this={plusEl} data-testid="frame-plus" aria-label="Frame options" aria-expanded={menuOpen} onpointerdown={(e) => e.stopPropagation()} onclick={() => (menuOpen = !menuOpen)}><Plus size="1.1em" strokeWidth={2} /></button>
              {#if menuOpen}
                <div class="frame-menu" role="menu" data-testid="frame-menu">
                  <button type="button" role="menuitem" data-testid="frame-menu-full" onpointerdown={(e) => e.stopPropagation()} onclick={() => chooseItem(f, 'full')}>{full.includes(f.key) ? 'Viewport height' : 'Full height'}</button>
                  {#each menuItemsFor(f) as item (item.id)}
                    <button type="button" role="menuitem" data-testid={`frame-menu-${item.id}`} onpointerdown={(e) => e.stopPropagation()} onclick={() => chooseItem(f, item.id)}>{item.label}</button>
                  {/each}
                  <span class="menu-sep"></span>
                  <button type="button" role="menuitem" class="danger" data-testid="frame-menu-delete" onpointerdown={(e) => e.stopPropagation()} onclick={() => chooseItem(f, 'delete')}>Delete</button>
                </div>
              {/if}
            {/if}
          {/if}
        </div>
      {/each}
    </div>
  {/snippet}
  {#snippet hud()}
    {#if focus === null && flows.length === 0 && swarm === null}<div class="no-flows" data-testid="flows-none"><p>No flows yet. Record one and Feega draws every step as a screen.</p><button type="button" data-testid="flows-none-record" onclick={onrecord}>Record a flow</button></div>{/if}
    {#if focus === null}<FlowsTopBar {mode} percent={percentOf(view.scale)} onmode={(next) => (chosen = next)} onzoom={(direction) => shell?.zoomStep(direction)} />{/if}
    {#if playing && playFrame}<PlayView src={cards.srcOf(playFrame)!} title={`${externalLabel(playFrame.route)} · ${SIZES[playFrame.size].label}`} width={SIZES[playFrame.size].width ?? playFrame.width} onexit={() => (playing = null)} />{/if}
    {#if brokenLabel(cards.broken.length)}<button type="button" class="broken-count" title="Flows that cannot reach their state any more" data-testid="canvas-broken" onclick={showBroken}>{brokenLabel(cards.broken.length)}</button>{/if}
    {#if focus === null && details && hintShown({ flows: flows.length, pages: rowsIn.length, dismissed: hintDismissed })}<FlowsEmpty {onask} ondismiss={ondismisshint} />{/if}
  {/snippet}
  {#snippet bar()}
    {#if focus !== null}
      <button type="button" aria-label="Back to Flows" title="Back to Flows (Esc)" data-testid="page-back" onclick={onclose}><ArrowLeft size={16} strokeWidth={1.5} /></button>
      <button type="button" aria-label="Undo" title="Undo (Cmd+Z)" data-testid="page-undo" disabled={!canUndo} onclick={onundo}><Undo2 size={16} strokeWidth={1.5} /></button>
      <button type="button" class:on={playing !== null} aria-label="Play" title="Play the page (P)" data-testid="page-play" onclick={togglePlay}><Play size={16} strokeWidth={1.5} /></button>
    {/if}
    {#if focus === null}
    <button type="button" class="record" class:labelled={flows.length === 0} aria-label="Record a flow" title="Record a flow: use the page, Feega draws each step" data-testid="canvas-record" onclick={onrecord}><span class="rec" aria-hidden="true"></span>{#if flows.length === 0}<span class="record-label" data-testid="canvas-record-first">Record a flow</span>{/if}</button>
    <button type="button" class:on={commenting} aria-label="Comment on a snapshot" title="Comment on a snapshot: drag an area, or click a point (C)" data-testid="canvas-snap-comment" onclick={() => (commenting = !commenting)}><MessageSquare size={16} strokeWidth={1.5} /></button>
    <button type="button" aria-label="Add a note" title="Add a sticky note (N)" data-testid="canvas-note" onclick={() => ((pointer = null), addNote())}><StickyNote size={16} strokeWidth={1.5} /></button>
    <button type="button" aria-label="Tidy up" title="Tidy up: put every frame back in its automatic place" data-testid="canvas-reset-layout" onclick={resetLayout}><LayoutGrid size={16} strokeWidth={1.5} /></button>
    {/if}
    <button type="button" class:on={siteChecks.markers} aria-label="Checks" title="Show the problems on the page" data-testid="canvas-checks" onclick={() => (siteChecks.markers = !siteChecks.markers)}><ScanSearch size={16} strokeWidth={1.5} /></button>
  {/snippet}
  {#snippet deviceRow(frame: CanvasFrame)}
    {@const Icon = DEVICE_ICON[frame.size] ?? Monitor}
    <span class="device-name"><Icon size="1.1em" strokeWidth={1.5} />{SIZES[frame.size].label}<em>{SIZES[frame.size].width ?? frame.width}×{SIZES[frame.size].height ?? frame.height}</em></span>
    <button type="button" class="device-play" aria-label={`Play ${SIZES[frame.size].label}`} title={`Play on ${SIZES[frame.size].label}`} data-testid="frame-play" onpointerdown={(e) => e.stopPropagation()} onclick={() => (playing = frame.key)}><Play size="0.9em" strokeWidth={1.5} /></button>
  {/snippet}
  {#snippet card(frame: CanvasFrame)}
    {#if frame.variant}<b>{frame.variant.label}</b><span>{noteOf(frame)}</span>{:else}<b>{externalLabel(frame.route)}</b><span>{frame.target === null ? 'Dynamic route' : dimsOf(frame)}</span>{/if}
    {#if frame.target === null}<div class="manual"><ExampleField pattern={frame.route} onadd={(path) => onadd(frame.route, path)} /></div>{/if}
  {/snippet}
</CanvasShell>

<SiteChecks pages={checkPages} {base} {changed} {moving} />

{#if asking}
  <SnapComposer ask={asking} enabled={commentsOn} onsend={(draft) => (onsnapcomment(draft), (asking = null))} oncancel={() => (asking = null)} />
{/if}

<style>
  :global(.canvas[data-testid='pages-canvas']) {
    --canvas-bg: color-mix(in srgb, #9a8a6a 9%, var(--vscode-editor-background, #fff));
    --canvas-dot: color-mix(in srgb, var(--ui-text) 11%, transparent);
  }

  .no-flows {
    position: absolute;
    top: 50%;
    left: 50%;
    z-index: 5;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    transform: translate(-50%, -50%);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm, 13px);
    text-align: center;
  }

  .no-flows p {
    margin: 0;
    max-width: 28em;
  }

  .no-flows button {
    padding: 8px 16px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-text);
    color: var(--ui-panel);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  :global(.zoombar .record.record) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  :global(.zoombar .record.record.labelled) {
    width: auto;
    padding: 0 10px 0 8px;
  }

  .frame-tools {
    position: absolute;
    top: 0;
    left: 0;
    pointer-events: none;
  }

  .device-name {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
  }

  .device-name em {
    color: var(--ui-text-3, var(--ui-text-2));
    font-style: normal;
    opacity: 0.7;
  }

  .device-play {
    display: grid;
    place-items: center;
    font-size: inherit;
    width: 1.8em;
    height: 1.8em;
    border: 1px solid var(--ui-border);
    border-radius: 0.3em;
    background: var(--ui-surface, transparent);
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .device-play:hover {
    color: var(--ui-text);
  }

  .slot {
    position: absolute;
    pointer-events: none;
    font-size: calc(12px / var(--zoom));
  }

  .plus {
    position: absolute;
    top: 50%;
    left: calc(100% + 14px / var(--zoom));
    display: grid;
    place-items: center;
    width: calc(28px / var(--zoom));
    height: calc(28px / var(--zoom));
    margin-top: calc(-14px / var(--zoom));
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--ui-accent);
    color: #fff;
    font-size: calc(14px / var(--zoom));
    cursor: pointer;
    pointer-events: auto;
    will-change: transform;
  }

  .frame-menu {
    position: absolute;
    top: 50%;
    left: calc(100% + 52px / var(--zoom));
    display: flex;
    flex-direction: column;
    min-width: 11em;
    padding: 0.3em;
    border-radius: calc(10px / var(--zoom));
    background: var(--ui-panel);
    box-shadow:
      0 0 0 calc(1px / var(--zoom)) color-mix(in srgb, var(--ui-text) 12%, transparent),
      0 calc(8px / var(--zoom)) calc(24px / var(--zoom)) color-mix(in srgb, #000 35%, transparent);
    font-size: calc(13px / var(--zoom));
    transform: translateY(-50%);
    pointer-events: auto;
  }

  .frame-menu button {
    padding: 0.45em 0.8em;
    border: 0;
    border-radius: calc(6px / var(--zoom));
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .frame-menu button:hover {
    background: var(--ui-input);
  }

  .frame-menu .danger {
    color: var(--ui-danger, #e5484d);
  }

  .menu-sep {
    height: calc(1px / var(--zoom));
    margin: 0.3em 0;
    background: var(--ui-divider);
  }

  .copy-tag {
    position: absolute;
    left: 0;
    bottom: calc(100% + 0.5em);
    color: var(--ui-text-2);
    font-size: calc(var(--label) * 1.15);
    font-weight: 600;
    white-space: nowrap;
  }

  .copy-tag em {
    margin-left: 0.6em;
    padding: 0.1em 0.6em;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    font-size: 0.7em;
    font-style: normal;
    font-weight: 500;
  }

  .pick {
    position: absolute;
    outline: calc(2px / var(--zoom)) solid var(--ui-accent);
    pointer-events: none;
  }

  .pick.drop {
    outline-style: dashed;
  }

  .pick.aimed {
    outline-width: calc(1px / var(--zoom));
  }

  .tags {
    position: absolute;
    top: calc(-18px / var(--zoom));
    left: calc(-2px / var(--zoom));
    display: flex;
    align-items: center;
    height: 18px;
    transform: scale(var(--tag-scale));
    transform-origin: 0 0;
  }

  .label {
    max-width: 320px;
    padding: 0 4px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: var(--ui-text-xs);
    line-height: 18px;
  }

  .label :global(.crumbs) {
    pointer-events: none;
  }

  .outline {
    position: absolute;
    inset: 0;
    outline: calc(2px / var(--zoom)) solid var(--ui-accent);
    pointer-events: none;
  }

  .handle {
    --size: calc(10px / var(--zoom));
    position: absolute;
    width: var(--size);
    height: var(--size);
    margin: calc(var(--size) / -2) 0 0 calc(var(--size) / -2);
    border: calc(1.5px / var(--zoom)) solid var(--ui-accent);
    border-radius: calc(2px / var(--zoom));
    background: #fff;
    pointer-events: auto;
  }

  .h-nw { left: 0; top: 0; cursor: nwse-resize; }
  .h-n { left: 50%; top: 0; cursor: ns-resize; }
  .h-ne { left: 100%; top: 0; cursor: nesw-resize; }
  .h-e { left: 100%; top: 50%; cursor: ew-resize; }
  .h-se { left: 100%; top: 100%; cursor: nwse-resize; }
  .h-s { left: 50%; top: 100%; cursor: ns-resize; }
  .h-sw { left: 0; top: 100%; cursor: nesw-resize; }
  .h-w { left: 0; top: 50%; cursor: ew-resize; }

  .edit,
  .dims {
    position: absolute;
    top: calc(100% + 1.4em);
    left: 50%;
    transform: translateX(-50%);
    padding: 0.35em 1.1em;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-weight: 500;
    white-space: nowrap;
  }

  .edit {
    cursor: pointer;
    pointer-events: auto;
  }

  .dims {
    font-variant-numeric: tabular-nums;
  }

  .rec {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ui-danger, #e5484d);
  }

  .record-label {
    white-space: nowrap;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    font-weight: 500;
  }

  .row-label {
    position: absolute;
    display: flex;
    align-items: baseline;
    overflow: hidden;
    margin: 0;
    padding-bottom: var(--label-pad);
    transform: translateY(-100%);
    color: var(--ui-text-2);
    font-size: calc(var(--label) * 1.15);
    line-height: 1.25;
    font-weight: 600;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }

  .name {
    flex: 0 1 auto;
    min-width: 5em;
    overflow: hidden;
    padding: 0;
    border: 0;
    text-align: left;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .name:hover {
    color: var(--ui-text);
  }

  .row-label > :global(*:not(.name)) {
    flex: none;
  }

  .row-label.on {
    color: var(--ui-text);
  }

  .broken-count {
    position: absolute;
    top: 56px;
    left: 12px;
    z-index: 6;
    width: auto;
    height: 28px;
    border: 0;
    padding: 0 10px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-danger, #e5484d) 18%, transparent);
    color: var(--ui-danger, #e5484d);
    font-size: var(--ui-text-sm);
    font-weight: 600;
    white-space: nowrap;
  }

  .proposal-dot {
    align-self: center;
    width: 0.6em;
    height: 0.6em;
    margin-left: 0.8em;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange, var(--ui-accent));
  }

  .chip {
    margin-left: 0.8em;
    padding: 0.1em 0.7em;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: 0.7em;
    font-weight: 500;
    cursor: pointer;
  }

  .chip:hover {
    background: var(--ui-input-hover);
  }

  .chip.on {
    background: color-mix(in srgb, var(--ui-accent) 20%, transparent);
    color: var(--ui-accent-text, var(--ui-accent));
  }

  .tools {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
    margin-left: 0.8em;
    vertical-align: middle;
  }

  .tool {
    display: grid;
    place-items: center;
    padding: 0.15em 0.3em;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 0.8em;
    cursor: pointer;
  }

  .tool.on {
    background: var(--ui-accent);
    color: #fff;
  }

  .comment {
    padding: 0.1em 0.7em;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-orange) 22%, transparent);
    color: var(--ui-orange);
    font: inherit;
    font-size: 0.7em;
    font-weight: 500;
    cursor: pointer;
  }

  .tag {
    margin-left: 0.6em;
    padding: 0.1em 0.6em;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 0.7em;
    font-weight: 500;
  }

  .manual {
    position: relative;
    z-index: 1;
    width: 60%;
    margin-top: calc(8px / var(--zoom));
    font-size: min(calc(13px / var(--zoom)), 5cqw);
  }

  .manual :global(.field) {
    font-size: inherit;
  }

  .manual :global(input) {
    height: 1.8em;
  }
</style>
