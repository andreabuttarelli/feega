<script lang="ts">
  import { WhereField } from './editor-mode';
  import { viewFacts } from './view-facts.svelte';
  import CanvasShell from './CanvasShell.svelte';
  import { camerasOf, showsAny } from './place-cameras';
  import { replayOnFrame, shotOf } from './canvas-shot';
  import { shotArrowOf, type ShotWorld } from './canvas-shot-plan';
  import SwarmLayer from './SwarmLayer.svelte';
  import AgentCursors from './AgentCursors.svelte';
  import { spots, type Spot } from './agent-spots.svelte';
  import { Place } from '../agents/agent-place-kind';
  import { Following } from './follow';
  import { follows } from './follow-state.svelte';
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
  import { capturer, liveSnap, type Appearance } from './canvas-capture';
  import { cardLinks } from './canvas-links';
    import { pageUrlOf } from './app-address';
    import { pathOf } from './frame-opening';
  import { externalLabel, frameIsExternal, isExternal } from './external-pages';
  import { Seen, type Reached } from '../agents/show-steps';
  import { probePagesOf, startBoundsOf, unionOf, type Bounds, type CanvasFrame } from './canvas-layout';
  import { openOf, type CanvasOpen } from './canvas-open';
  import { unsavedSnaps } from './canvas-cache';
  import { sessionSnaps } from './canvas-session';
  import type { CachedSnap } from '../host/flows-cache';
  import { emptyFlowsView, prunedView, type FlowsViewState } from './flows-view-state';
  import { retakeNeeded, type Geometry } from './canvas-geometry';
  import { desktopShell, pagesOwnProcess } from './host';
  import { SNAP_CONCURRENCY, StateWay, snapFor, snapQueue, type BranchSnap, type SnapAnchor, type SnapJob } from './canvas-snaps';
  import { changedPictures, pageKeysOf } from './canvas-stale';
  import { groupBounds, isTyping, viewChanged, ZoomControls, type CanvasView, type Point, type Viewport } from './canvas-view';
  import { BRIDGE_READY, KEY, Mode, REST, SCROLL, SCROLLED, type HostMessage, type Pick, type Source } from '../messages';
  import { selectorOf } from './page-bridge';
  import { restsNow } from './frame-rest';
  import { DoubleClick, afterDoubleClick } from './double-click-edit';
  import ExampleField from './ExampleField.svelte';
  import { FocusKind, landingOf, type FlowsFocus } from './flows-focus';
  import RecordedFlows from './RecordedFlows.svelte';
  import FlowsEmpty from './FlowsEmpty.svelte';
  import ExamplePicker from './ExamplePicker.svelte';
  import { camera } from './camera-policy.svelte';
  import { cardBridge } from './card-bridge';
  import { Company, PickMode, askViewOf, isElement, picksWith, pointInCard, slotOf, worldRect } from './flow-picks';
  import { flowPicks } from './flow-picks.svelte';
  import { cardRects } from './card-rects.svelte';
  import { layoutRecorded, recordedArrows } from './recorded-layout';
  import type { FlowMark, Results } from './flow-status';
  import { type AgentFinding, type LoadedFlow } from '../host/flow-record';
  import { viewOfStep } from './flow-view';
  import type { NewView } from './boards-state.svelte';
  import { findingPrompt } from './flow-agent-checks';
  import FlowArrows from './FlowArrows.svelte';
  import Plus from '@lucide/svelte/icons/plus';
  import Play from '@lucide/svelte/icons/play';
  import X from '@lucide/svelte/icons/x';
  import PlayView from './PlayView.svelte';
  import { DropKind, dropOf, type Drop } from './reorder';
  import { Freezing } from './canvas-pool';
  import { EXTRA_LABELS, PAGE_GAP, PAGE_LOADING, PLAY_KEY, focusedKey, liveKeys, liveWith, loadKeys, wokenKey, pageDevices, pageHeights, pageKeys, withReport, placeholderBoxes, prefetchFrames, snugPage, type Measured } from './page-view';
  import { emptyFlowLayout, isEmptyLayout, type FlowLayout, type FrameBox } from '../host/flow-layout-file';
  import { GestureKind, Handle, freeBox, isCopy, presetOf, boxOfFrame, frameKey, isPage, layoutOf, movedBox, placedFrames, NEIGHBOUR_GAP, resizedBox, restHeight, sizeOfBox, variantIdOf, variantKey, deviceKey } from './flow-boxes';
  import { FLOW_ROW_HEAD, leadFirst, shownDevices, toggleDevice, type Devices } from './flow-layout';
  import { sectionedLayout } from './flow-sections';
  import { flowStates } from './flow-states.svelte';
  import { NoticeKind, alertText, brokenLabel } from './card-alert';
  import { Reach } from './card-replay';
  import CardNotice from './CardNotice.svelte';
  import SectionLabels from './SectionLabels.svelte';
  import { wheelOwner } from './page-wheel';
  import { withPageHeight, framesBounds, pagesBytes, shownHeight } from './page-height';
  import { ALL_DEVICES, deviceChoice, deviceModeOf, flowShown, pageCommand, pageView } from './flow-devices.svelte';
  import { PAGE_MODES, PageMode, ScrollBehaviour, Surface, placeFor } from './page-mode';
  import { placeholdersFor } from './placeholder-flows';
  import type { TestAccount } from '../host/test-account';
  import { NodeKind, chipOf, toggleAll, treeEdgesOf, treeOf } from './flow-tree';
  import { arrowsOf, edgesOf, isErrorPage, type Arrow } from './flows';
  import { hoverGrace } from './hover-grace';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import Tablet from '@lucide/svelte/icons/tablet';
  import Monitor from '@lucide/svelte/icons/monitor';
  import type { FilesChange } from './files-change';
  import type { PageTarget } from './comments';
  import IssueBadge from './IssueBadge.svelte';
  import SiteChecks from './SiteChecks.svelte';
  import CheckMarkers from './CheckMarkers.svelte';
  import { siteChecks } from './site-checks.svelte';
  import { ExampleKind, type PageRow } from './pages';
  import { SIZES, Size } from './sizes';
  import VariantBand from './VariantBand.svelte';
  import { nextName } from './page-variant-menu';
  import { bandOf, type BandCard } from './variant-band';
  import type { VariantsView } from '../host/page-variants';
  import type { Proposal } from '../host/proposals/proposal';
  import SpacingBars from './SpacingBars.svelte';
  import SizeGrips from './SizeGrips.svelte';
  import type { Scales } from '@feega/live-edit/theme-scales';
  import type { SizeGrip, Sizes } from './size-grips';
  import PickBox from './PickBox.svelte';
  import PickTags from './PickTags.svelte';
  import type { CanvasFlash } from './AgentFlash.svelte';
  import { PickLook, markAt, type DrawingPage } from './in-page';
  import { tagScale } from './canvas-labels';

  const GRIPS_MIN_PX = 40;

  type Props = { commentPins?: { id: string; number: number; source: string }[]; onpin?: (id: string) => void; stowed?: boolean; speak?: (path: string) => string; onwantedit?: () => void; generation?: number; flash?: CanvasFlash | null; warm?: string | null; focus?: string | null; lead?: Size; synced?: boolean; account?: TestAccount | null; details?: boolean; warnings?: boolean; tool?: Mode; onselect?: (context: string | null) => void; onmenu?: (pick: Pick, at: Point) => void; onpick?: (pick: Pick | null, card: string | null, all: Pick[]) => void; onspacing?: (pick: Pick, cssProp: string, value: string) => void; onspacingpreview?: (pick: Pick, cssProp: string, value: string) => void; scales?: Scales | null; onsize?: (pick: Pick, sizes: Sizes) => void; onsizepreview?: (pick: Pick, sizes: Sizes) => void; onhug?: (pick: Pick, grip: SizeGrip) => void; swarmLink?: ReturnType<typeof agentLink> | null; swarm?: Scenario | null; pageVariants?: VariantsView | null; proposals?: Proposal[]; onvariant?: (id: string | null, route: string) => void; onnewvariant?: (name: string, route: string) => void; restored?: FlowsViewState; onstate?: (state: FlowsViewState) => void; cacheStamp?: number; cacheStale?: string[]; onsnaps?: (entries: CachedSnap[]) => void; landOn?: FlowsFocus | null; flows?: LoadedFlow[]; analyzing?: boolean; results?: Results; marks?: Record<string, FlowMark>; replaying?: string | null; onask?: (prompt: string) => void; onexample?: (route: string, path: string) => void; onlinks?: (paths: string[]) => void; hintDismissed?: boolean; ondismisshint?: () => void; onrecord?: () => void; onreplay?: (slug: string) => void; onretake?: (slug: string, step: number) => unknown; onbranch?: (slug: string, step: number) => void; onsignin?: () => void; signinIcon?: string; layout?: FlowLayout; layoutResets?: number; onlayout?: (layout: FlowLayout) => void; rows: PageRow[]; base: string; current?: Pick | null; company?: Company; layerHover?: Pick | null;   onedit?: (at: Point) => void; editing?: boolean; ondrop?: (pick: Pick, drop: Drop) => void; onframe?: (key: string) => void; onopen: (target: CanvasOpen) => void; onadd: (pattern: string, path: string) => void; oncomment: (page: PageTarget) => void; onclose: () => void; onwander?: (path: string) => void; changed: FilesChange | null; askAgent?: ((spoken?: string) => void) | null; appearance?: Appearance; appearanceKey?: string; voice?: ((message: HostMessage) => void) | null };

  let { commentPins = [], onpin = () => undefined, stowed = false, speak = (path) => path, onwantedit = () => undefined, generation = 0, flash = null, warm = null, focus = null, lead = Size.Desktop, synced = false, account = null, details = true, warnings = true, tool = Mode.Design, onselect = () => undefined, onmenu = () => undefined, onpick = () => undefined, onspacing = () => undefined, onspacingpreview = () => undefined, scales = null, onsize = () => undefined, onsizepreview = () => undefined, onhug = () => undefined, swarmLink = null, swarm = null, pageVariants = null, proposals = [], onvariant = () => undefined, onnewvariant = () => undefined, restored = emptyFlowsView(), onstate = () => undefined, cacheStamp = 0, cacheStale = [], onsnaps = () => undefined, landOn = null, flows = [], analyzing = false, results = {}, marks = {}, replaying = null, onask = () => undefined, onexample = () => undefined, onlinks = () => undefined, hintDismissed = false, ondismisshint = () => undefined, onrecord = () => undefined, onreplay = () => undefined, onretake = () => undefined, onbranch = () => undefined, onsignin = () => undefined, signinIcon, layout: layoutIn = emptyFlowLayout(), layoutResets = 0, onlayout = () => undefined, rows: rowsIn, base, current = null, company = Company.Alone, layerHover = null, onedit = () => undefined, editing = false, ondrop = () => undefined, onframe = () => undefined, onopen, onadd, onclose, onwander, changed, askAgent = null, appearance = () => [], appearanceKey = '', voice = null }: Props = $props();
  let pinned = $state<string[]>([]);
  let reached = $state<{ route: string; from: string }[]>([]);
  const placeholderRow = (route: string): PageRow => ({ route, dynamic: false, current: true, kind: ExampleKind.Found, examples: [], notFound: null });
  const rows = $derived(focus === null ? (swarm ? withReached(rowsIn, reached) : []) : (() => {
    const matched = rowsIn.filter((row) => row.route === focus);
    return matched.length > 0 ? matched : [placeholderRow(focus)];
  })());

  const FLOWS_MIN_LIVE_WIDTH = 250;

  let snaps = $state<Record<string, { target: string; url: string; capped: boolean; height: number; anchors?: SnapAnchor[]; branches?: BranchSnap[]; geometry?: Geometry }>>({});
  let open = $state<string[]>(untrack(() => restored.open));
  let devices = $state<Devices>(untrack(() => (Object.keys(layoutIn.devices).length > 0 ? (layoutIn.devices as Devices) : restored.devices)));
  let boxes = $state<Record<string, FrameBox>>(untrack(() => layoutIn.boxes));
  let hidden = $state<string[]>(untrack(() => layoutIn.hidden));
  let removed = $state<string[]>(untrack(() => restored.removed));
  let copies = $state<string[]>(untrack(() => layoutIn.copies));
  let full = $state<string[]>(untrack(() => layoutIn.full));
  const EXTRA_CLOSE_GAP = 16;
  let extraByRoute = $state<Record<string, Size[]>>({});
  const enableExtra = (route: string, size: Size) => {
    const current = extraByRoute[route] ?? [];
    if (current.includes(size)) {
      return;
    }
    extraByRoute = { ...extraByRoute, [route]: [...current, size] };
  };
  const disableExtra = (route: string, size: Size) => {
    const current = extraByRoute[route] ?? [];
    if (!current.includes(size)) {
      return;
    }
    extraByRoute = { ...extraByRoute, [route]: current.filter((one) => one !== size) };
    if (selected === frameKey(route, size)) {
      selected = null;
    }
  };
  let menuOpen = $state(false);
  let selected = $state<string | null>(null);
  let gesture = $state<{ key: string; kind: GestureKind; box: FrameBox } | null>(null);
  let navOpen = $state<string[]>(untrack(() => restored.navOpen));
  let touched = $state(false);
  let activeKey = $state<string | null>(null);
  let hovered = $state<string | null>(null);
  let playing = $state<string | null>(null);
  let failed = $state<string[]>([]);
  let refreshing = $state<string[]>([]);
  const overtaken = new Set<string>();
  const outOfDate = () => [...new Set([...queue.stale(), ...overtaken])];
  let view = $state<CanvasView>({ scale: 1, x: 0, y: 0 });
  let viewport = $state<Viewport>({ w: 0, h: 0 });

  const queue = snapQueue({ max: SNAP_CONCURRENCY, store: sessionSnaps, capture: (job, signal) => capturer(base, appearance, desktopShell?.snapPage)(job, signal), changed: publish });

  const SAVE_QUIET_MS = 300;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let snapTimer: ReturnType<typeof setTimeout> | undefined;

  const rowOf = (route: string) => rows.find((r) => r.route === route) ?? rowsIn.find((r) => r.route === route);

  const filesOfKey = (key: string): string[] => {
    const route = layout.frames.find((f) => f.key === key)?.route ?? key.split('::')[0];
    const row = rowOf(route);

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
    refreshing = outOfDate();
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

  $effect(() => {
    const keys = cacheStale;
    keys.length > 0 && untrack(() => scheduleInvalidate(keys));
  });

  let liveHeights = $state<Record<string, Measured>>({});
  const targetOfKey = (key: string) => {
    const row = rowOf(key.split('::')[0]);

    return row ? (row.dynamic ? (row.examples[0]?.path ?? null) : row.route) : null;
  };
  const heights = $derived(pageHeights(snaps, liveHeights, targetOfKey));
  const grew = (key: string, tall: number, path?: string) => (liveHeights = withReport(liveHeights, key, tall, path, targetOfKey(key)));
  const treeOfRow = (route: string, states: PageRow['states']) => treeOf(route, states, snaps[`${route}::${Size.Desktop}`]?.branches);
  const cards = flowStates({ frames: () => layout.frames, routes: () => rows.map((r) => r.route), base: () => base, synced: () => synced, account: () => account, removed: () => removed, moving: () => moving, rerun, speak: (path) => speak(path) });
  onDestroy(cards.close);
  const trees = $derived(Object.fromEntries(rows.map((r) => [r.route, treeOfRow(r.route, r.states).filter((node) => !removed.includes(node.key))])));
  const withTree = $derived(rows.map((r) => r.route).filter((route) => trees[route].length > 0));
  const shownTrees = $derived(focus === null ? Object.fromEntries(open.filter((route) => trees[route]).map((route) => [route, trees[route]])) : {});
  const laid = $derived(sectionedLayout(rows, focus === null ? cards.gates : {}, focus === null ? devices : pageDevices(focus, extraByRoute), heights, shownTrees));
  const roomy = $derived({ ...laid, frames: leadFirst(laid.frames, lead) });
  const auto = $derived(focus === null ? roomy : { ...roomy, ...snugPage(roomy) });
  const fullNow = $derived(focus === null ? full : pageKeys(focus, extraByRoute));
  const placed = $derived(placedFrames(auto.frames, focus === null ? boxes : {}, focus === null ? hidden : [], focus === null ? copies : [], fullNow, heights, focus === null ? NEIGHBOUR_GAP : PAGE_GAP));
  const boxedBounds = $derived([...Object.values(focus === null ? boxes : {}).map((box) => ({ x: box.x, y: box.y, width: box.w, height: box.h })), ...(fullNow.length > 0 ? placed : [])].reduce<Bounds>((all, box) => unionOf(all, { x: box.x, y: box.y, width: box.width, height: box.height }), auto.bounds));
  const single = $derived(focus !== null && pageView.mode === PageMode.Single);
  const singleKey = $derived(single ? (modeFrames[0]?.key ?? null) : null);
  const focusKey = () => singleKey ?? focusedKey(focus!, selected, extraByRoute, lead);
  const boxOf = (f: CanvasFrame): Bounds => ({ x: f.x, y: f.y, width: f.width, height: f.height });
  const bare = $derived(single && PAGE_MODES[pageView.mode].surface === Surface.Bare);
  $effect(() => {
    pageView.bytes = focus === null ? 0 : pagesBytes(placed, devicePixelRatio);
  });
  const fixed = $derived(focus === null ? placed : withPageHeight(placed, pageView.height));
  const staged = $derived(focus === null ? { frames: placed, view: null } : placeFor(pageView.mode, fixed, { size: pageView.device, custom: pageView.custom }, pageView.area));
  const modeFrames = $derived(staged.frames);
  const modeBounds = $derived(single && modeFrames.length > 0 ? boxOf(modeFrames[0]) : fixed === placed ? boxedBounds : framesBounds(fixed, auto.bounds));
  const layout = $derived({ ...auto, frames: gesture ? modeFrames.map((f) => (f.key === gesture!.key ? { ...f, x: gesture!.box.x, y: gesture!.box.y, width: gesture!.box.w, height: gesture!.box.h, pageHeight: gesture!.box.h } : f)) : modeFrames, bounds: modeBounds });
  const enabledExtra = $derived(focus === null ? [] : (extraByRoute[focus] ?? []));
  const extraSlots = $derived(single ? [] : placeholderBoxes(layout.frames, focus, enabledExtra));
  const extraFrames = $derived(focus === null || single ? [] : layout.frames.filter((f) => f.route === focus && !f.variant && enabledExtra.includes(f.size)));
  const RECORDED_OFFSET = 700;
  const mode = $derived(deviceModeOf(deviceChoice.chosen, flows));
  const shownFlows = $derived(flows.filter((f) => flowShown(f, mode)));

  const viewOfFlowStep = (slug: string, index: number): NewView | null => viewOfStep(flows, slug, index);

  const recorded = $derived(layoutRecorded(focus === null ? shownFlows : [], { x: layout.bounds.x, y: layout.bounds.y + layout.bounds.height + RECORDED_OFFSET }, results, marks));
  const VARIANTS_OFFSET = 700;
  const band = $derived(bandOf(layout.frames.filter((f) => f.size === Size.Desktop && !f.variant).map((f) => ({ route: f.route, target: f.target })), focus === null ? (pageVariants?.rows ?? []) : [], base, pageUrlOf, { x: layout.bounds.x, y: Math.max(layout.bounds.y + layout.bounds.height, recorded.bounds ? recorded.bounds.y + recorded.bounds.height : 0) + VARIANTS_OFFSET }));
  const openVariant = (id: string | null, route: string) => (onvariant(id, route), onopen({ route, size: Size.Desktop }));
  const pickedVariant = (card: BandCard) => openVariant(card.id, card.route);
  const withPlaceholders = $derived(unionOf(unionOf(layout.bounds, recorded.bounds), placeholders.bounds));
  const bounds = $derived(band.cards.length ? unionOf(withPlaceholders, band.bounds) : withPlaceholders);
  const recordedLines = $derived(recordedArrows(recorded.cards));
  const PLACEHOLDER_GAP = 400;
  const placeholders = $derived(layoutRecorded(focus === null && swarm === null && analyzing ? placeholdersFor(shownFlows.length, analyzing, mode) : [], { x: recorded.bounds?.x ?? layout.bounds.x, y: recorded.bounds ? recorded.bounds.y + recorded.bounds.height + PLACEHOLDER_GAP : layout.bounds.y + layout.bounds.height + RECORDED_OFFSET }, {}, {}));
  const placeholderLines = $derived(recordedArrows(placeholders.cards));
  const shown = $derived(Object.fromEntries(layout.frames.filter((f) => f.variant?.url || snapFor(snaps, f.key, f.target)).map((f) => [f.key, f.variant?.url ? { url: f.variant.url, capped: f.variant.capped } : { url: snapFor(snaps, f.key, f.target)!.url, capped: snapFor(snaps, f.key, f.target)!.capped || snapFor(snaps, f.key, f.target)!.height > f.height, geometry: snapFor(snaps, f.key, f.target)!.geometry }])));
  const unrendered = $derived([...failed, ...layout.frames.filter((f) => f.variant?.kind === NodeKind.State && f.variant.way === null && !cards.isCard(f)).map((f) => f.key)]);

  const problemsOf = $derived(Object.fromEntries(siteChecks.problems(rows).map((page) => [page.route, page])));
  const checkPages = $derived(probePagesOf(rowsIn));

  const sourcesOf = (f: CanvasFrame): string[] => (f.size === Size.Desktop && !f.variant ? [...new Set(rowOf(f.route)?.refs?.map((ref) => ref.file))] : []);

  const pathsOf = (f: CanvasFrame): string[] => (f.size === Size.Desktop && !f.variant ? [...new Set(rowOf(f.route)?.refs?.map((ref) => ref.to))] : []);
  const deviceOf = (f: CanvasFrame) => (boxes[f.key] && f.width !== SIZES[f.size].width ? { w: f.width, h: f.height } : { w: SIZES[f.size].width ?? f.width, h: SIZES[f.size].height ?? f.height });
  const jobOf = (f: CanvasFrame): SnapJob => ({ key: f.key, target: f.target!, x: f.x, y: f.y, width: f.width, height: f.height, device: deviceOf(f), context: cards.contextOf(f), sources: sourcesOf(f), paths: pathsOf(f), ...extrasOf(f) });

  const WAYS: Record<string, StateWay> = { force: StateWay.Force, visit: StateWay.Visit, data: StateWay.Data };

  const extrasOf = (f: CanvasFrame): Partial<SnapJob> => (f.variant ? { state: { way: WAYS[f.variant.way!], kind: f.variant.key.split(':state:')[1] } } : { branches: f.size === Size.Desktop && focus === null });

  const retaking = new Set<string>();
  const drawnInPage = desktopShell?.snapPage === undefined;

  function retake(key: string, frame: HTMLIFrameElement, geometry: Geometry) {
    focus !== null && onframe(key);
    const f = layout.frames.find((one) => one.key === key);
    if (!f || f.target === null || retaking.has(key) || !retakeNeeded(snaps[key]?.geometry, geometry)) {
      return;
    }
    if (drawnInPage) {
      pendingInvalid.add(key);
      return;
    }
    const job = jobOf(f);
    retaking.add(key);
    void liveSnap(frame, job, appearance, desktopShell?.snapPage)
      .then((snap) => snap && queue.adopt(job, snap))
      .finally(() => retaking.delete(key));
  }


  const FIRST_REQUEST_MARKER = '.feega/first-request.json';
  const LIVE_RETAKE_MS = 1500;
  const INVALIDATE_DEBOUNCE_MS = 400;
  const retakeTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const pendingInvalid = new Set<string>();
  let invalidTimer: ReturnType<typeof setTimeout> | undefined;

  const scheduleInvalidate = (keys: string[]) => {
    keys.forEach((key) => pendingInvalid.add(key));
    drawnInPage && keys.forEach((key) => overtaken.add(key));
    if (pendingInvalid.size === 0) {
      return;
    }
    clearTimeout(invalidTimer);
    invalidTimer = setTimeout(() => {
      const next = [...pendingInvalid].filter((key) => (drawnInPage ? readyIframe(key) : shownIframe(key)) === null);
      drawnInPage ? next.forEach((key) => pendingInvalid.delete(key)) : pendingInvalid.clear();
      next.forEach((key) => overtaken.delete(key));
      queue.invalidate(next);
      refreshing = outOfDate();
    }, INVALIDATE_DEBOUNCE_MS);
  };

  $effect(() => {
    focus;
    untrack(() => scheduleInvalidate([]));
  });

  const shownIframe = (key: string) => document.querySelector<HTMLIFrameElement>(`[data-testid=pages-canvas] [data-key="${key}"] iframe.shown`);
  const readyIframe = (key: string) => document.querySelector<HTMLIFrameElement>(`[data-testid=pages-canvas] [data-key="${key}"] iframe[data-ready=true]`);

  function retakeLive(key: string) {
    const frame = shownIframe(key);
    const f = layout.frames.find((one) => one.key === key);
    if (!frame || !f || f.target === null || drawnInPage) {
      return;
    }
    clearTimeout(retakeTimers.get(key));
    retakeTimers.set(
      key,
      setTimeout(() => {
        retakeTimers.delete(key);
        const job = jobOf(f);
        void liveSnap(frame, job, appearance, desktopShell?.snapPage).then((snap) => snap && queue.adopt(job, snap));
      }, LIVE_RETAKE_MS)
    );
  }

  onDestroy(() => {
    retakeTimers.forEach(clearTimeout);
    clearTimeout(invalidTimer);
    clearTimeout(snapTimer);
    clearTimeout(saveTimer);
  });

  const wanted = (f: CanvasFrame) => f.target !== null && !cards.needsSignIn(f) && (f.variant === undefined || (f.variant.kind === NodeKind.State && f.variant.way !== null));

  const LIVE_GRACE_MS = 3000;
  let livening = $state<string | null>(null);

  $effect(() => {
    livening = focus;
    const timer = setTimeout(() => (livening = null), LIVE_GRACE_MS);

    return () => clearTimeout(timer);
  });

  const deviceSlot = (f: CanvasFrame) => (f.route === focus && f.variant === undefined && pageKeys(f.route, extraByRoute).includes(f.key) ? `device:${f.size}` : f.key);

  const awaitsLive = (f: CanvasFrame) => (f.route === livening || (drawnInPage && readyIframe(f.key) !== null)) && snapFor(snaps, f.key, f.target) === undefined;
  const nearby = $derived(focus === null || livening !== null ? [] : prefetchFrames(rowsIn, focus, extraByRoute));

  $effect(() => {
    if (moving) {
      return;
    }
    queue.want([...layout.frames.filter((f) => wanted(f) && !awaitsLive(f)), ...(roaming ? [] : nearby.filter((f) => wanted(f) && !(drawnInPage && snaps[f.key])))].map(jobOf), view, viewport, focus === null ? [] : loadKeys(focus, extraByRoute));
    refreshing = outOfDate();
  });

  let seen = untrack(() => changed);

  $effect(() => {
    if (changed && changed !== seen) {
      seen = changed;
      const keys = pageKeysOf(layout.frames, changed.files);
      const pictures = [...new Set([...keys, ...changedPictures([...queue.snaps.keys()], changed.files)])];
      scheduleInvalidate(pictures);
      pictures.forEach(retakeLive);
      rerun(keys.filter((key) => layout.frames.some((f) => f.key === key && f.variant && cards.isCard(f))));
      changed.files.includes(FIRST_REQUEST_MARKER) && refreshAll();
    }
  });

  $effect(() => () => queue.want([], view, viewport));

  const INTERACTION_QUIET_MS = 600;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let moving = $state(false);
  const NEARBY_QUIET_MS = 2000;
  let nearbyTimer: ReturnType<typeof setTimeout> | undefined;
  let roaming = $state(false);

  const cameras = camerasOf(untrack(() => base ?? ''));
  const cameraOf = (route: string | null) => (touched && !(route !== null && pageView.mode === PageMode.Single) ? $state.snapshot(view) : null);
  const FILL = 0.9;

  const filling = (box: Bounds): Bounds => {
    const width = box.width * FILL;
    const reach = pageView.area.w > 0 ? (width * pageView.area.h) / pageView.area.w : box.height;

    return { x: box.x + (box.width - width) / 2, y: box.y, width, height: Math.min(box.height, reach) };
  };

  const leadBounds = $derived.by(() => {
    const own = focus === null ? [] : layout.frames.filter((f) => f.route === focus);
    const first = own.find((f) => f.size === lead) ?? own[0];

    return first ? filling({ x: first.x, y: first.y, width: first.width, height: first.height }) : null;
  });
  const startCamera = untrack(() => cameras.reopened(focus) ?? (focus === null ? restored.view : null));
  const flowsCamera = () => (focus === null ? cameraOf(null) : cameras.reopened(null));
  const stateNow = (): FlowsViewState => prunedView({ ...emptyFlowsView(), view: flowsCamera(), devices: $state.snapshot(devices), open: $state.snapshot(open), navOpen: $state.snapshot(navOpen), removed: $state.snapshot(removed) }, rows.map((r) => r.route));

  const keepCamera = () => camera.steady && cameras.left(focus, cameraOf(focus));

  const flushState = () => (clearTimeout(saveTimer), (saveTimer = undefined), keepCamera(), onstate(stateNow()));

  const planSave = () => (clearTimeout(saveTimer), (saveTimer = setTimeout(flushState, SAVE_QUIET_MS)));

  $effect(() => {
    void [devices, open, navOpen, view, touched, removed];
    untrack(planSave);
  });

  onDestroy(() => {
    const moved = shell?.settleNow() ?? false;
    cameras.left(focus, cameraOf(focus));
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
    roaming = true;
    clearTimeout(nearbyTimer);
    nearbyTimer = setTimeout(() => (roaming = false), NEARBY_QUIET_MS);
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
  const TITLE_SIZE_MIN_ZOOM = 0.35;
  const TITLE_SIZE_MIN_PX = 230;
  const sizeFits = (screenWidth: number, zoom: number) => zoom >= TITLE_SIZE_MIN_ZOOM && screenWidth >= TITLE_SIZE_MIN_PX;

  const hover = hoverGrace((route) => (hovered = route));

  const watchArrow = (arrow: Arrow | null) => (activeKey = arrow?.key ?? null);
  const toggleNav = (id: string) => (navOpen = navOpen.includes(id) ? navOpen.filter((one) => one !== id) : [...navOpen, id]);
  const toggle = (route: string, size: Size) => ((devices = toggleDevice(devices, route, size)), planLayout());
  let shell = $state<{ cameraNow: () => CanvasView; glideBack: (kept: CanvasView) => void; wholeInView: (box: Bounds) => boolean; revealOn: (box: Bounds) => void; scrollCard: (key: string, by: number) => Promise<void>; whereIs: (selector: string, keyPrefix: string) => Promise<{ key: string; rect: { x: number; y: number; w: number; h: number } } | null>; locate: (selector: string) => Promise<{ key: string; rect: { x: number; y: number; w: number; h: number } } | null>; claim: () => void; remember: () => void; focusOn: (bounds: Bounds) => void; zoomStep: (direction: 1 | -1) => void; follow: (point: Point, scale: number) => void; track: (point: Point, scale: number) => void; unfocus: () => void; fitAll: () => void; settleNow: () => boolean; fitStart: () => void; returnTo: (kept: CanvasView | null) => void }>();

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

  let pointer: { x: number; y: number } | null = null;

  const REFRESH_SETTLE_MS = 2000;

  export function refreshAll() {
    const keys = layout.frames.map((f) => f.key);
    scheduleInvalidate(keys);
    keys.forEach(retakeLive);
    setTimeout(() => rerun(keys), REFRESH_SETTLE_MS);
  }

  export async function pickSource(source: Source, instance = 0) {
    const card = picks.list[0]?.card ?? (focus === null ? cardFrames[0]?.key : focusKey());
    const found = card ? await bridge.find(card, selectorOf(source), instance) : null;
    found && card && picks.adopt([{ card, pick: found }]);
  }

  export function pickAll(all: Pick[]) {
    const card = picks.list[0]?.card ?? (focus === null ? cardFrames[0]?.key : focusKey());
    card && picks.adopt(all.map((pick) => ({ card, pick })));
  }

  export function locate(selector: string) {
    return shell?.locate(selector) ?? Promise.resolve(null);
  }

  export function whereIs(selector: string, keyPrefix: string) {
    return shell?.whereIs(selector, keyPrefix) ?? Promise.resolve(null);
  }

  const POINT_WAIT_MS = 2800;
  const POINT_POLL_MS = 150;
  const CARD_TOP_PX = 120;
  const CAMERA_SETTLE_MS = 500;

  type CardRect = { key: string; rect: { x: number; y: number; w: number; h: number } };

  async function spotOf(selector: string, keyPrefix: string): Promise<CardRect | null> {
    const until = Date.now() + POINT_WAIT_MS;
    for (let found = await whereIs(selector, keyPrefix); Date.now() < until; found = await whereIs(selector, keyPrefix)) {
      if (found) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, POINT_POLL_MS));
    }

    return whereIs(selector, keyPrefix);
  }

  export async function bringIn(selector: string, keyPrefix: string): Promise<(CardRect & Reached) | null> {
    const first = await spotOf(selector, keyPrefix);
    const frame = first ? cardFrames.find((one) => one.key === first.key) : undefined;
    if (!first || !frame || !shell) {
      return null;
    }
    const kept = shell.cameraNow();
    const lower = first.rect.y + first.rect.h > frame.height;
    const upper = first.rect.y < 0;
    (lower || upper) && (await shell.scrollCard(first.key, first.rect.y - CARD_TOP_PX));
    const spot = (lower || upper ? await whereIs(selector, first.key) : null) ?? first;
    const box = { x: frame.x + spot.rect.x, y: frame.y + spot.rect.y, width: spot.rect.w, height: spot.rect.h };
    const needsCamera = !shell.wholeInView(box);
    needsCamera && shell.revealOn(box);
    await new Promise((resolve) => setTimeout(resolve, needsCamera ? CAMERA_SETTLE_MS : 0));
    const seen = shell.wholeInView(box) ? Seen.Shown : Seen.OutOfSight;
    const moved = shell.cameraNow() !== kept;

    return { ...spot, seen, undo: moved ? () => shell?.glideBack(kept) : null };
  }

  export async function pickSelector(selector: string, keyPrefix = ''): Promise<boolean> {
    const card = picks.list[0]?.card ?? (focus === null ? cardFrames.find((frame) => frame.key.startsWith(keyPrefix))?.key : focusKey());
    const found = card ? await bridge.find(card, selector) : null;
    found && card && picks.adopt([{ card, pick: found }]);

    return found !== null;
  }

  let liveStills = $state<Record<string, string>>({});

  export async function paintLive(keys: string[]): Promise<void> {
    for (const key of keys) {
      const el = shownIframe(key) ?? readyIframe(key);
      const png = el ? await shotOf(el) : null;
      png && (liveStills[key] = png);
    }
  }

  export function shotWorld(): ShotWorld {
    return {
      focusedRoute: focus,
      frames: layout.frames.map((f) => ({ key: f.key, label: `${f.route} ${f.size}`, route: f.route, size: f.size, x: f.x, y: f.y, width: f.width, height: f.height, url: shown[f.key]?.url ?? liveStills[f.key] ?? null })),
      cards: recorded.cards.map((c) => ({ key: `flow:${c.key}`, label: c.label, flow: c.flow, x: c.x, y: c.y, width: c.width, height: c.height, url: c.image })),
      arrows: recordedLines.map((arrow) => shotArrowOf(arrow, view.scale))
    };
  }

  const SWARM_SETTLE_MS = 3000;
  const FRAME_LABEL_CLEARANCE = 24;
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
    if (around && !camera.steady) {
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
  const FLOW_CURSOR_AT = 0.7;
  let agentCursors = $state.raw<AgentCursorView[]>([]);

  const agentFrames = (route: string | undefined) => {
    const desk = single ? layout.frames : layout.frames.filter((f) => f.size === Size.Desktop && !f.variant);

    return route ? desk.filter((f) => f.route === route) : [...desk.filter((f) => f.route === currentRoute), ...desk.filter((f) => f.route !== currentRoute)];
  };

  async function agentWhere(spot: Spot) {
    if (spot.place && spot.place !== Place.Flows) {
      return null;
    }
    const flow = spot.place && focus === null ? (recorded.rows.find((row) => row.slug === spot.id) ?? recorded.rows.at(-1)) : undefined;
    if (flow) {
      return { x: flow.x + flow.width * FLOW_CURSOR_AT, y: flow.y + AGENT_TOP_PX };
    }
    const frames = agentFrames(spot.route);
    const selector = targetSelector(spot);
    for (const box of frames) {
      const iframe = selector ? swarmIframe(box.route, box.size) : null;
      const rect = iframe ? (await replayOnFrame(iframe, LOCATE_SELECTOR(selector!))).rect : undefined;
      if (rect) {
        return { x: box.x + rect.x + rect.w / 2, y: box.y + rect.y + rect.h / 2, selector: selector!, card: box.key };
      }
    }
    const side = frames[0];

    return side ? { x: side.x + side.width + AGENT_SIDE_PX, y: side.y + AGENT_TOP_PX } : null;
  }

  function followCursor() {
    const led = follows.state.mode === Following.On ? agentCursors.find((cursor) => cursor.seed === follows.state.agent) : undefined;
    if (!led) {
      return;
    }
    const flow = recorded.rows.find((row) => row.slug === follows.state.last[led.seed]?.point.id);
    flow ? shell?.focusOn(flow) : shell?.follow(led.point, SWARM_ZOOM);
  }

  $effect(() => {
    const heard = spots.list;
    recorded.rows.length;
    let current = true;
    void untrack(() => placeSpots(heard, agentWhere, (agent) => whoIs(agent, roster.defs), (seed) => lookBook.lookOf(seed).color)).then((placed) => current && (agentCursors = placed)).then(() => current && followCursor());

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

  const fixAgent = (flowName: string, finding: AgentFinding) => onask(findingPrompt(flowName, finding));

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

  const SCROLL_RESYNC_MS = 700;
  let scrolledBy = $state<Record<string, number>>({});

  $effect(() => {
    void singleKey;
    void pageView.area.w;
    void pageView.area.h;
    const timer = setTimeout(() => scrollFrame(0, 0), SCROLL_RESYNC_MS);

    return () => clearTimeout(timer);
  });

  function heardCard(event: MessageEvent) {
    if (event.data?.type === SCROLLED && typeof event.data.y === 'number') {
      const key = liveCards().find((one) => one.win === event.source)?.key;
      key && (scrolledBy = { ...scrolledBy, [key]: event.data.y });
      aimSeq++;
      aimed = null;
    }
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
  const wheelKey = $derived(focus === null ? null : wheelOwner({ height: pageView.height, active: selected, keys: cardFrames.map((f) => f.key) }));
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
    let trackRaf = 0;
    let pending: { x: number; y: number } | null = null;
    shell?.claim();
    const flushTrack = () => {
      trackRaf = 0;
      if (!pending) {
        return;
      }
      const { x, y } = pending;
      pending = null;
      const dx = (x - from.x) / view.scale;
      const dy = (y - from.y) / view.scale;
      gesture = { key, kind, box: handle ? resizedBox(origin, handle, dx, dy) : movedBox(origin, dx, dy) };
    };
    const move = (e: PointerEvent) => {
      if (!gesture && Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_THRESHOLD_PX) {
        return;
      }
      pending = { x: e.clientX, y: e.clientY };
      if (!trackRaf) {
        trackRaf = requestAnimationFrame(flushTrack);
      }
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (trackRaf) {
        cancelAnimationFrame(trackRaf);
        trackRaf = 0;
      }
      flushTrack();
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

  async function selectRoot(frame: CanvasFrame, e: PointerEvent) {
    if (e.button !== 0 || !cards.isCard(frame)) {
      return;
    }
    selected = frame.key;
    await picks.chooseRoot(frame.key);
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

  let appearanceSeen = untrack(() => appearanceKey);

  $effect(() => {
    if (appearanceKey === appearanceSeen) {
      return;
    }
    appearanceSeen = appearanceKey;
    untrack(() => queue.invalidate(pageFrames.map((f) => f.key)));
  });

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

  const PLUS_SETTLE_PX = 0.05;

  let plusEl = $state<HTMLElement | null>(null);

  $effect(() => {
    const el = plusEl;
    if (!el) {
      return;
    }
    let pull = { x: 0, y: 0 };
    let id = 0;

    const tick = () => {
      id = 0;
      const parent = el.parentElement;
      if (!parent) {
        return;
      }
      const box = parent.getBoundingClientRect();
      const centre = { x: box.right + PLUS_GAP_PX + PLUS_SIZE_PX / 2, y: box.top + box.height / 2 };
      const at = pointer;
      const dx = at ? at.x - centre.x : 0;
      const dy = at ? at.y - centre.y : 0;
      const away = Math.hypot(dx, dy);
      const strength = at && away > 0 && away < PLUS_RANGE_PX ? Math.min(PLUS_PULL_PX, away * 0.25) : 0;
      const goal = strength === 0 ? { x: 0, y: 0 } : { x: (dx / away) * strength, y: (dy / away) * strength };
      if (strength === 0 && pull.x === 0 && pull.y === 0) {
        return;
      }
      pull = { x: pull.x + (goal.x - pull.x) * PLUS_EASE, y: pull.y + (goal.y - pull.y) * PLUS_EASE };
      const settled = Math.hypot(goal.x - pull.x, goal.y - pull.y) < PLUS_SETTLE_PX;
      if (settled && strength === 0) {
        pull = { x: 0, y: 0 };
        el.style.transform = '';
        return;
      }
      if (settled) {
        pull = goal;
      }
      el.style.transform = `translate(${pull.x / view.scale}px, ${pull.y / view.scale}px)`;
      if (!settled) {
        id = requestAnimationFrame(tick);
      }
    };

    const onmove = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      if (id !== 0) {
        return;
      }
      id = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onmove, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onmove);
      if (id !== 0) {
        cancelAnimationFrame(id);
      }
    };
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
    if (camera.steady && focus !== null) {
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
  const picks = flowPicks({ at: bridge.at, find: bridge.find, follow: bridge.follow });
  const rects = cardRects(bridge.track);
  bridge.onmoved((card, slot, rect) => {
    picks.moved(card, slot, rect);
    rects.moved(card, slot, rect);
  });

  const AGENT_MARKS = 'agent';
  $effect(() => rects.follow(AGENT_MARKS, agentCursors.flatMap(({ id, on }) => (on ? [{ card: on.card, slot: id, target: { selector: on.selector } }] : []))));

  const PIN_MARKS = 'comment';
  const PIN_SIZE = 20;
  $effect(() => rects.follow(PIN_MARKS, pageFrames.flatMap((frame) => commentPins.map((pin) => ({ card: frame.key, slot: pin.id, target: { source: pin.source, index: 0 } })))));
  const pinsNow = $derived(
    pageFrames.flatMap((frame) =>
      commentPins.flatMap((pin) => {
        const rect = rects.of(PIN_MARKS, frame.key, pin.id);

        return rect ? [{ ...pin, key: `${frame.key}|${pin.id}`, x: frame.x + rect.x + rect.width, y: frame.y + rect.y }] : [];
      })
    )
  );

  const cursorsNow = $derived(
    agentCursors.map((cursor) => {
      const rect = cursor.on && rects.of(AGENT_MARKS, cursor.on.card, cursor.id);
      const frame = rect && layout.frames.find((one) => one.key === cursor.on!.card);

      return rect && frame ? { ...cursor, point: { x: frame.x + rect.x + rect.width / 2, y: frame.y + rect.y + rect.height / 2 + cursor.on!.lane } } : cursor;
    })
  );
  onDestroy(bridge.close);

  const pickedCard = $derived(cardFrames.find((f) => f.key === picks.list[0]?.card) ?? null);
  const underFrameLabel = (box: Bounds) => pageFrames.some((f) => box.x >= f.x && box.x < f.x + f.width && box.y - f.y < FRAME_LABEL_CLEARANCE && box.y >= f.y);
  const pickBoxes = $derived(pickedCard ? picks.list.map((one) => ({ id: slotOf(one.pick), pick: one.pick, box: worldRect(pickedCard, one.pick.rect) })) : []);

  let aimed = $state<{ card: string; pick: Pick } | null>(null);
  let aiming = false;
  const aimedCard = $derived(aimed ? (cardFrames.find((f) => f.key === aimed!.card) ?? null) : null);
  const aimedBox = $derived(aimed && aimedCard && !(pickedCard?.key === aimed.card && pickBoxes.some((one) => one.id === slotOf(aimed!.pick))) ? worldRect(aimedCard, aimed.pick.rect) : null);

  const layerFrame = $derived(cardFrames.find((f) => f.key === (picks.list[0]?.card ?? (focus === null ? '' : focusKey()))) ?? null);
  const layerBox = $derived(focus !== null && layerHover && layerFrame && !pickBoxes.some((one) => one.id === slotOf(layerHover!)) ? worldRect(layerFrame, layerHover.rect) : null);

  let aimSeq = 0;
  let aimedKey = '';
  let aimRaf = 0;
  let aimInFlight = false;
  let aimPending: { frame: CanvasFrame; x: number; y: number; rect: DOMRect } | null = null;
  let aimRectCache: { key: string; el: HTMLElement; rect: DOMRect } | null = null;

  $effect(() => {
    void view;
    void viewport;
    aimRectCache = null;
  });

  $effect(() => {
    const clearAimRect = () => (aimRectCache = null);
    window.addEventListener('resize', clearAimRect);
    return () => window.removeEventListener('resize', clearAimRect);
  });

  function readAimRect(key: string, el: HTMLElement): DOMRect {
    if (aimRectCache && aimRectCache.key === key && aimRectCache.el === el) {
      return aimRectCache.rect;
    }
    const rect = el.getBoundingClientRect();
    aimRectCache = { key, el, rect };
    return rect;
  }

  async function flushAim() {
    aimRaf = 0;
    if (aimInFlight || !aimPending) {
      return;
    }
    const job = aimPending;
    aimPending = null;
    const { frame, x, y, rect } = job;
    if (aimed && aimed.card !== frame.key) {
      aimed = null;
    }
    const seq = ++aimSeq;
    aimedKey = frame.key;
    aimInFlight = true;
    const point = pointInCard({ x, y }, rect, frame.width);
    const found = await bridge.at(frame.key, point);
    aimInFlight = false;
    if (seq === aimSeq && aimedKey === frame.key) {
      aimed = isElement(found) ? { card: frame.key, pick: found } : null;
    }
    if (aimPending && !aimRaf) {
      aimRaf = requestAnimationFrame(() => void flushAim());
    }
  }

  function aim(frame: CanvasFrame, e: PointerEvent) {
    if (tool !== Mode.Design) {
      aimed = null;
      return;
    }
    if (e.buttons !== 0 || !cards.isCard(frame) || cards.holdBack(frame) || !bridge.ready(frame.key)) {
      return;
    }
    const el = e.currentTarget as HTMLElement;
    aimPending = { frame, x: e.clientX, y: e.clientY, rect: readAimRect(frame.key, el) };
    if (!aimRaf) {
      aimRaf = requestAnimationFrame(() => void flushAim());
    }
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
    const beside = company;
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
      const next = picksWith(picks.list, { card: picks.list[0]?.card ?? focusKey(), pick: now }, beside);
      if (next) {
        picks.adopt(next);
      }
    });
  });

  let framedFor = untrack(() => focus);

  $effect(() => {
    const now = focus;
    if (now === framedFor) {
      return;
    }
    const from = framedFor;
    framedFor = now;
    untrack(async () => {
      cameras.left(from, cameraOf(from));
      selected = null;
      picks.clear();
      await tick();
      shell?.returnTo(cameras.entered(now, from));
    });
  });

  $effect(() => {
    const last = picks.list.at(-1);
    untrack(() => focus !== null && onpick(last?.pick ?? null, last?.card ?? null, picks.list.map((one) => one.pick)));
  });

  const pickIn = (frame: CanvasFrame, e: MouseEvent, mode: PickMode): Promise<boolean> =>
    picks.choose(frame.key, pointInCard({ x: e.clientX, y: e.clientY }, (e.currentTarget as HTMLElement).getBoundingClientRect(), frame.width), mode);

  let pointerActions = 0;

  type Offer = { frame: CanvasFrame; pick: Pick; at: Point };

  let offered = $state.raw<Offer | null>(null);
  let offersAsked = 0;
  const offeredBox = $derived.by(() => {
    const card = offered && cardFrames.find((f) => f.key === offered!.frame.key);

    return offered && card ? worldRect(card, offered.pick.rect) : null;
  });

  async function offerEdit(frame: CanvasFrame, e: MouseEvent) {
    if (!cards.isCard(frame) || cards.holdBack(frame)) {
      return;
    }
    const at = pointInCard({ x: e.clientX, y: e.clientY }, (e.currentTarget as HTMLElement).getBoundingClientRect(), frame.width);
    const asked = ++offersAsked;
    const found = await bridge.at(frame.key, at);
    if (asked !== offersAsked) {
      return;
    }
    if (!isElement(found)) {
      offered = null;
      return;
    }
    if (offered?.frame.key === frame.key && slotOf(offered.pick) === slotOf(found)) {
      onwantedit();
      return;
    }
    offered = { frame, pick: found, at };
  }

  async function takeOffer(offer: Offer) {
    offered = null;
    selected = offer.frame.key;
    await tick();
    await picks.choose(offer.frame.key, offer.at, PickMode.Replace);
  }

  $effect(() => {
    const offer = offered;
    tool === Mode.Design && offer && untrack(() => void takeOffer(offer));
  });

  async function clicked(frame: CanvasFrame, e: MouseEvent) {
    if (heldClick) {
      return;
    }
    if (tool === Mode.Navigate) {
      camera.steady && (await offerEdit(frame, e));
      return;
    }
    if (tool === Mode.Interact) {
      selected = frame.key;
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
    const action = ++pointerActions;
    const found = await pickIn(frame, e, e.shiftKey ? PickMode.Toggle : PickMode.Replace);
    if (!found && !e.shiftKey && action === pointerActions) {
      picks.clear();
    }
  }

  async function menued(frame: CanvasFrame, e: MouseEvent) {
    if (tool !== Mode.Design || !cards.isCard(frame) || cards.holdBack(frame)) {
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
    if (tool === Mode.Interact || (tool === Mode.Navigate && !camera.steady)) {
      return;
    }
    if (tool === Mode.Navigate) {
      offersAsked += 1;
      offered = null;
      onwantedit();
    }
    if (!cards.isCard(frame) || cards.holdBack(frame)) {
      openFrame(frame);
      return;
    }
    const at = pointInCard({ x: e.clientX, y: e.clientY }, (e.currentTarget as HTMLElement).getBoundingClientRect(), frame.width);
    pointerActions++;
    await afterDoubleClick({
      target: focus === null ? DoubleClick.Overview : DoubleClick.Page,
      select: () => (selected = frame.key),
      choose: () => picks.choose(frame.key, at, e.shiftKey ? PickMode.Add : PickMode.Replace),
      settle: tick,
      edit: () => onedit(at),
      open: () => openFrame(frame)
    });
  }

  type Reorder = { frame: CanvasFrame; box: DOMRect; pick: Pick; active: boolean };

  const DRAG_SLOP_PX = 6;
  let reorder: Reorder | null = null;
  let dragSeq = 0;
  let dragRaf = 0;
  let dragInFlight = false;
  let dragPending: Point | null = null;
  let dragStart: Point = { x: 0, y: 0 };
  let heldClick = false;
  let drop = $state<{ card: string; drop: Drop; onto: Pick } | null>(null);

  const insidePick = (at: Point, rect: Pick['rect']) => at.x >= rect.x && at.x <= rect.x + rect.width && at.y >= rect.y && at.y <= rect.y + rect.height;

  function pressElement(frame: CanvasFrame, e: PointerEvent) {
    if (tool !== Mode.Design) {
      return;
    }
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
    window.addEventListener('pointercancel', dropElement, { once: true });
  }

  async function flushDrag() {
    dragRaf = 0;
    if (dragInFlight || !dragPending || !reorder) {
      return;
    }
    const at = dragPending;
    dragPending = null;
    const seq = ++dragSeq;
    dragInFlight = true;
    const target = await bridge.at(reorder.frame.key, at);
    dragInFlight = false;
    if (seq === dragSeq && reorder) {
      const onto = isElement(target) ? target : null;
      const found = onto ? dropOf(reorder.pick, onto, at) : null;
      drop = found && onto ? { card: reorder.frame.key, drop: found, onto } : null;
    }
    if (dragPending && reorder && !dragRaf) {
      dragRaf = requestAnimationFrame(() => void flushDrag());
    }
  }

  function dragElement(e: PointerEvent) {
    if (!reorder) {
      return;
    }
    const at = pointInCard({ x: e.clientX, y: e.clientY }, reorder.box, reorder.frame.width);
    if (!reorder.active && Math.hypot(at.x - dragStart.x, at.y - dragStart.y) < DRAG_SLOP_PX) {
      return;
    }
    reorder.active = true;
    dragPending = at;
    if (!dragRaf) {
      dragRaf = requestAnimationFrame(() => void flushDrag());
    }
  }

  function dropElement() {
    window.removeEventListener('pointermove', dragElement);
    window.removeEventListener('pointerup', dropElement);
    window.removeEventListener('pointercancel', dropElement);
    cancelAnimationFrame(dragRaf);
    dragRaf = 0;
    dragPending = null;
    dragSeq++;
    const done = reorder?.active ? drop : null;
    const dragged = reorder?.active ?? false;
    const pick = reorder?.pick;
    reorder = null;
    drop = null;
    aimed = null;
    if (!dragged) {
      return;
    }
    heldClick = true;
    setTimeout(() => (heldClick = false));
    done && pick && ondrop(pick, done.drop);
  }

  const linePlace = (line: Drop['line'], onto: Pick['rect']) => `left:${line.x - onto.x}px;top:${line.y - onto.y}px;width:${line.w}px;height:${line.h}px`;

  const dropCard = $derived(drop ? (cardFrames.find((f) => f.key === drop!.card) ?? null) : null);
  const dropBox = $derived(drop && dropCard ? worldRect(dropCard, { x: drop.drop.line.x, y: drop.drop.line.y, width: drop.drop.line.w, height: drop.drop.line.h }) : null);

  onDestroy(() => {
    window.removeEventListener('pointermove', dragElement);
    window.removeEventListener('pointerup', dropElement);
    window.removeEventListener('pointercancel', dropElement);
    cancelAnimationFrame(dragRaf);
    cancelAnimationFrame(aimRaf);
  });

  const TIDY_KEY = 'KeyT';
  const DELETE_CODES = ['Delete', 'Backspace'];

  const DEVICE_ICON: Partial<Record<Size, typeof Monitor>> = { [Size.Tablet]: Tablet, [Size.Phone]: Smartphone };
  const togglePlay = () => (playing = playing === null ? focusKey() : null);
  let seenPlay = pageCommand.play;
  $effect(() => {
    const now = pageCommand.play;
    if (now !== seenPlay) {
      seenPlay = now;
      focus !== null && togglePlay();
    }
  });
  let seenDevice = pageCommand.device?.n ?? 0;
  $effect(() => {
    const asked = pageCommand.device;
    if (asked && asked.n !== seenDevice) {
      const frame = layout.frames.find((f) => f.size === asked.size);
      if (asked.size === ALL_DEVICES && shell && layout.frames.length) {
        seenDevice = asked.n;
        shell.focusOn(filling(bounds));
      }
      if (frame && shell) {
        seenDevice = asked.n;
        shell.focusOn(filling({ x: frame.x, y: frame.y, width: frame.width, height: frame.height }));
      }
    }
  });

  function onkeydown(e: KeyboardEvent) {
    if (stowed) {
      return;
    }
    e.key === 'Escape' && (offered = null);
    if (focus !== null && e.code === PLAY_KEY && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target as HTMLElement | null)) {
      togglePlay();
      return;
    }
    if (DELETE_CODES.includes(e.code) && focus === null && pickedFrame && !isTyping(e.target as HTMLElement | null)) {
      e.preventDefault();
      pickedFrame.variant ? removeCard(pickedFrame.key) : removeFrame(pickedFrame);
      return;
    }
    if (e.code === TIDY_KEY && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target as HTMLElement | null) && focus === null) {
      resetLayout();
      return;
    }
    if (e.code === EXPAND_KEY && !(camera.steady && focus !== null) && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target as HTMLElement | null)) {
      toggleEvery();
    }
  }

  const WAKE_DWELL_MS = 100;
  let woken = $state<string | null>(null);
  let wakeTimer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    focus;
    selected;
    woken = null;
  });

  function wakeOnDwell() {
    clearTimeout(wakeTimer);
    if (focus === null) {
      return;
    }
    wakeTimer = setTimeout(() => (woken = wokenKey(woken, hoveredKey, moving, focusedKey(focus!, selected, extraByRoute, lead))), WAKE_DWELL_MS);
  }

  function hoverFrame(frame: CanvasFrame | null) {
    hoveredKey = frame?.key ?? null;
    wakeOnDwell();
    if (!frame) {
      aimed = null;
      hover.leave();
      return;
    }
    hover.enter(frame.route);
  }

  const WAKE_AFTER_CHANGE_MS = 3000;
  let hoveredKey = $state<string | null>(null);
  let waking = $state(false);
  const awake = $derived({ active: focus === null || stowed ? null : focusKey(), hovered: stowed ? null : hoveredKey, waking, playing: playing !== null, moving });
  const scrollFrame = (dx: number, dy: number) => {
    const card = liveCards().find((one) => one.key === singleKey);
    card?.win.postMessage({ type: SCROLL, dx: -dx, dy: -dy }, card.origin);
  };
  const liveCards = () => [...document.querySelectorAll<HTMLIFrameElement>('[data-testid=pages-canvas] [data-key] iframe')].flatMap((el) => (el.contentWindow && el.src ? [{ key: el.closest('[data-key]')!.getAttribute('data-key')!, win: el.contentWindow, origin: new URL(el.src).origin }] : []));
  let drawers = $state<Record<string, number>>({});
  const page = $derived(singleKey !== null && drawers[singleKey] ? drawingPage(singleKey, drawers[singleKey], modeFrames[0].width < pageView.area.w) : null);

  function drawingPage(key: string, epoch: number, framed: boolean): DrawingPage {
    const post = (message: Record<string, unknown>) => {
      const card = liveCards().find((one) => one.key === key);
      card?.win.postMessage(message, card.origin);
    };

    return { post, epoch, framed };
  }

  let gliding = $state(false);

  function glided(on: boolean) {
    gliding = on;
    if (on) {
      aimSeq++;
      aimPending = null;
      aimed = null;
    }
  }

  const tellRest = (card: { key: string; win: Window; origin: string }) => card.win.postMessage({ type: REST, on: restsNow(card.key, awake) }, card.origin);

  $effect(() => {
    void awake;
    untrack(() => liveCards().forEach(tellRest));
  });

  $effect(() => queue.rest(playing !== null));

  $effect(() => {
    if (!changed) {
      return;
    }
    waking = true;
    const timer = setTimeout(() => (waking = false), WAKE_AFTER_CHANGE_MS);

    return () => clearTimeout(timer);
  });

  function restOnReady(event: MessageEvent) {
    if (event.data?.type !== BRIDGE_READY) {
      return;
    }
    const card = liveCards().find((one) => one.win === event.source);
    if (!card) {
      return;
    }
    tellRest(card);
    if (event.data.marks === true) {
      drawers = { ...drawers, [card.key]: (drawers[card.key] ?? 0) + 1 };
    }
  }

  $effect(() => {
    window.addEventListener('message', restOnReady);

    return () => window.removeEventListener('message', restOnReady);
  });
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
  const rowByRoute = $derived(new Map(rows.map((r) => [r.route, r])));
  const fileOf = (route: string) => rowByRoute.get(route)?.file ?? null;
  const currentRoute = $derived(rows.find((r) => r.current)?.route ?? null);

  const dimsOf = (f: CanvasFrame) => (f.variant ? f.variant.label : `${SIZES[sizeOfBox({ w: f.width, h: f.height }) ?? f.size].label} · ${f.width} × ${f.pageHeight}`);
  const deskOf = (route: string) => layout.frames.find((f) => f.route === route && f.size === Size.Desktop && !f.variant);
  const frameTitle = (f: CanvasFrame) => ((sizeOfBox(boxOfFrame(f)) ?? f.size) === Size.Desktop && !f.variant ? '' : dimsOf(f));

  const noteOf = (f: CanvasFrame) => (f.variant?.way === null && f.variant.kind === NodeKind.State ? 'Cannot be shown from code' : 'Loading');

  const hitOf = (f: CanvasFrame) => ({
    label: `Select ${f.target ?? f.route} at ${SIZES[f.size].label}`,
    description: f.target === null ? 'Dynamic route: type a value to open it' : `Select ${f.target}. Double-click to edit it`,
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

<svelte:window {onkeydown} {onpointerdown} onmessage={heardCard} />

<CanvasShell
  {stowed}
  {flash}
  {page}
  onglide={glided}
  zoomControls={ZoomControls.Hidden}
  bind:this={shell}
  frames={layout.frames}
  {bounds}
  startBounds={camera.steady && leadBounds ? leadBounds : focus === null ? startBoundsOf(bounds, recorded.bounds) : single ? bounds : topOf(bounds)}
  liveOnly={focus === null || pagesOwnProcess ? null : singleKey ? [singleKey] : liveWith(liveKeys(focus, selected, extraByRoute, lead), woken)}
  scrollInside={single && PAGE_MODES[pageView.mode].scroll === ScrollBehaviour.InsideFrame ? scrollFrame : null}
  native={singleKey ?? wheelKey}
  still={single ? staged.view : null}
  onarea={(w, h) => ((pageView.area.w = w), (pageView.area.h = h))}
  maxLoading={focus === null ? undefined : PAGE_LOADING}
  freezing={focus === null ? Freezing.AfterPaint : Freezing.Never}
  label="Flows"
  frameLabels="hover"
  testid="pages-canvas"
  frameLabel={frameTitle}
  titleRow={focus === null || bare ? undefined : deviceRow}
  snapshots={shown}
  srcOf={cards.srcOf}
  slotOf={deviceSlot}
  nameOf={cards.nameOf}
  holdBack={cards.holdBack}
  pinned={[...(focus === null ? [] : singleKey ? [singleKey] : loadKeys(focus, extraByRoute)), ...pinned, ...(selected ? [selected] : [])]}
  adaptive
  minLiveWidth={focus !== null && pagesOwnProcess ? 0 : FLOWS_MIN_LIVE_WIDTH}
  {unrendered}
  {refreshing}
  panMode={tool === Mode.Navigate}
  interactive={tool === Mode.Interact}
  editing={editing ? selected : null}
  startView={startCamera}
  keeps={(kept, size) => showsAny(bounds, kept, size)}
  onview={watch}
  {hitOf}
  onopen={clicked}
  onmenu={menued}
  ondblopen={doubled}
  onlabeldown={pressFrame}
  onclose={closeOrDeselect}
  onwander={focus === null ? undefined : onwander}
  onpress={pressElement}
  claims={() => reorder !== null}
  onheight={grew}
  onhover={hoverFrame}
  onaim={aim}
  onuser={() => turnCamera(CameraEvent.Gesture)}
  onpaint={retake}
  reload={reloads}
  {generation}
  warm={warm === null ? null : pathOf(pageUrlOf(warm, base))}
>
  {#snippet world()}
    <SectionLabels sections={auto.sections} login={auto.login} />
    {#if placeholders.cards.length > 0}
      <div class="placeholder-flows" inert aria-hidden="true" data-testid="flows-placeholder">
        <RecordedFlows cards={placeholders.cards} rows={placeholders.rows} replaying={null} onopen={() => undefined} onreplay={() => undefined} onsignin={() => undefined} skeleton />
        <FlowArrows arrows={placeholderLines} scale={view.scale} active={null} ring={null} onhover={() => undefined} ontoggle={() => undefined} />
      </div>
    {/if}
    <RecordedFlows cards={recorded.cards} rows={recorded.rows} branches={recorded.branches} {replaying} onopen={openRecorded} {onreplay} {onretake} {onbranch} viewOf={viewOfFlowStep} onfix={fixAgent} {onsignin} {signinIcon} hasAccount={account !== null} />
    <VariantBand cards={band.cards} active={pageVariants?.active ?? null} onpick={pickedVariant} />
    {#each focus === null ? layout.rows : [] as row (row.route)}
      {@const examples = rowByRoute.get(row.route)?.examples ?? []}
      <h2 class="row-label" class:on={row.route === currentRoute} style={`left:${deskOf(row.route)?.x ?? row.x}px;top:${deskOf(row.route)?.y ?? row.y + FLOW_ROW_HEAD}px;width:${deskOf(row.route)?.width ?? 0}px`} data-testid="canvas-row" onpointerdown={(e) => (e.target === e.currentTarget || (e.target as Element).closest('.name')) && deskOf(row.route) && pressFrame(deskOf(row.route)!, e)} onmouseenter={() => hover.enter(row.route)} onmouseleave={() => hover.leave()}>{#if row.dynamic && examples.length > 0}<ExamplePicker {examples} onpick={(path) => onexample(row.route, path)} />{:else}<button type="button" class="name" data-testid="canvas-row-name" title={deskOf(row.route) ? dimsOf(deskOf(row.route)!) : row.route}>{externalLabel(row.route)}</button>{/if}{#if isExternal(row.route)}<span class="tag" data-testid="canvas-external" title="A web page from outside this project">external</span>{/if}{#if warnings && details && problemsOf[row.route]}<IssueBadge problems={problemsOf[row.route]} />{/if}{#if details && chipOf(trees[row.route]) !== null}<button type="button" class="chip" class:on={open.includes(row.route)} data-testid="canvas-chip" title="Show what this page can become" onclick={() => toggleTree(row.route)}>{chipOf(trees[row.route])}</button>{/if}{#if row.dynamic && examples.length === 0}<span class="tag" data-testid="canvas-example">dynamic</span>{/if}</h2>
    {/each}
  {/snippet}
  {#snippet overlay()}
    <FlowArrows lit={swarmNow.lit} scale={view.scale} arrows={[...arrows, ...recordedLines]} {active} {ring} quiet={open.length > 0} onhover={watchArrow} ontoggle={toggleNav} />
    {#each layout.frames.filter((f) => f.variant && cards.reachOf(f.key)?.reach === Reach.Broken) as f (f.key)}
      <CardNotice kind={NoticeKind.Broken} box={f} text={alertText(cards.reachOf(f.key)!.failure!)} onupdate={() => updateFlow(f)} onremove={() => removeCard(f.key)} />
    {/each}
    {#each layout.frames.filter(cards.needsSignIn) as f (f.key)}
      <CardNotice kind={NoticeKind.SignIn} box={f} text={f.variant ? f.variant.label : 'After login'} {onsignin} />
    {/each}
    {#if warnings}<CheckMarkers frames={pageFrames} {fileOf} {onask} offsets={scrolledBy} {rects} {page} {gliding} />{/if}
    {#each pinsNow as pin (pin.key)}
      <button type="button" class="comment-pin" data-over-page data-testid="comment-pin" title="Open comment" style={`left:${pin.x - PIN_SIZE / 2}px;top:${pin.y - PIN_SIZE / 2}px`} onpointerdown={(e) => e.stopPropagation()} onclick={(e) => (e.stopPropagation(), onpin(pin.id))}>{pin.number}</button>
    {/each}
    <AgentCursors cursors={cursorsNow} clock={spots.clock} zoomed {page} />
    <SwarmLayer cursors={swarmNow.cursors} notes={swarmNow.notes} trails={liveOn ? live.trails : []} boxOf={swarmFrame} onfocus={focusPersona} />
    {#each pickBoxes as one (one.id)}
      <PickBox look={PickLook.Picked} box={one.box} {page} id={`pick:${one.id}`} at={markAt(one.pick)} testid="pick-outline"><PickTags pick={one.pick} inside={underFrameLabel(one.box)} ask={askAgent !== null && pickBoxes.length === 1} room={page && pickedCard ? pickedCard.x + pickedCard.width - one.box.x : null} scale={tagScale(view.scale)} /></PickBox>
    {/each}
    {#if tool === Mode.Design && pickBoxes.length === 1 && !pickBoxes[0].pick.ownText && pickBoxes[0].box.width * view.scale >= 80 && pickBoxes[0].box.height * view.scale >= 80}
      <SpacingBars
        box={pickBoxes[0].box}
        styles={pickBoxes[0].pick.styles}
        elements={pickBoxes[0].pick.elements}
        scale={view.scale}
        steps={scales?.spacing ?? null}
        {page}
        at={markAt(pickBoxes[0].pick)}
        onpreview={(cssProp, value) => onspacingpreview(pickBoxes[0].pick, cssProp, value)}
        oncommit={(cssProp, value) => onspacing(pickBoxes[0].pick, cssProp, value)}
      />
    {/if}
    {#if tool === Mode.Design && pickBoxes.length === 1 && pickBoxes[0].box.width * view.scale >= GRIPS_MIN_PX && pickBoxes[0].box.height * view.scale >= GRIPS_MIN_PX}
      <SizeGrips
        box={pickBoxes[0].box}
        styles={pickBoxes[0].pick.styles}
        scale={view.scale}
        steps={scales?.spacing ?? null}
        {page}
        at={markAt(pickBoxes[0].pick)}
        onpreview={(sizes) => onsizepreview(pickBoxes[0].pick, sizes)}
        oncommit={(sizes) => onsize(pickBoxes[0].pick, sizes)}
        onhug={(grip) => onhug(pickBoxes[0].pick, grip)}
      />
    {/if}
    {#if drop && dropBox}<PickBox look={drop.drop.kind === DropKind.Inside ? PickLook.Inside : PickLook.Line} box={dropBox} {page} id="drop" at={markAt(drop.onto)} place={linePlace(drop.drop.line, drop.onto.rect)} testid="drop-line" />{/if}
    {#if tool === Mode.Design && layerHover && layerBox}<PickBox look={PickLook.Aimed} box={layerBox} {page} id="layer" at={markAt(layerHover)} />{/if}
    {#if tool === Mode.Navigate && offered && offeredBox}
      <PickBox look={PickLook.Aimed} box={offeredBox} {page} id="offered" at={markAt(offered.pick)} testid="offered-outline" />
      <button type="button" class="offer" data-over-page data-testid="edit-offer" style={`left:${offeredBox.x + offeredBox.width / 2}px;top:${offeredBox.y}px`} onclick={onwantedit}>edit</button>
    {/if}
    {#if tool === Mode.Design && aimed && aimedBox}<PickBox look={PickLook.Aimed} box={aimedBox} {page} id="aimed" at={markAt(aimed.pick)} testid="hover-outline" />{/if}
    {#if focus !== null}
      {#each extraSlots as slot (slot.size)}
        <div class="extra-placeholder" data-testid="extra-placeholder" style={`left:${slot.x}px;top:${slot.y}px;width:${slot.width}px;height:${slot.height}px`}>
          <button type="button" class="extra-enable" data-testid={`extra-enable-${slot.size}`} onpointerdown={(e) => e.stopPropagation()} onclick={() => enableExtra(focus, slot.size)}>+ {slot.label}</button>
        </div>
      {/each}
      {#each extraFrames as frame (frame.key)}
        <button
          type="button"
          class="extra-close"
          data-testid={`extra-close-${frame.size}`}
          title={`Close ${EXTRA_LABELS[frame.size] ?? frame.size}`}
          aria-label={`Close ${EXTRA_LABELS[frame.size] ?? frame.size}`}
          style={`left:${frame.x + frame.width / 2}px;top:${frame.y + frame.height + EXTRA_CLOSE_GAP}px`}
          onpointerdown={(e) => e.stopPropagation()}
          onclick={() => disableExtra(focus, frame.size)}
        >
          <X size={14} />
        </button>
      {/each}
    {/if}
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
    {#if focus === null && shownFlows.length === 0 && swarm === null && !analyzing}<FlowsEmpty {onask} {onrecord} />{/if}
    {#if playing && playFrame}<PlayView src={cards.srcOf(playFrame)!} title={`${externalLabel(playFrame.route)} · ${SIZES[playFrame.size].label}`} size={single ? pageView.device : playFrame.size} width={playFrame.width} onexit={() => (playing = null)} />{/if}
    {#if brokenLabel(cards.broken.length)}<button type="button" class="broken-count" title="Flows that cannot reach their state any more" data-testid="canvas-broken" onclick={showBroken}>{brokenLabel(cards.broken.length)}</button>{/if}
  {/snippet}
  {#snippet deviceRow(frame: CanvasFrame)}
    {@const Icon = DEVICE_ICON[frame.size] ?? Monitor}
    {@const showSize = sizeFits(frame.width * view.scale, view.scale)}
    <span class="device-name" role="button" tabindex="-1" data-testid="device-name" onpointerdown={(e) => selectRoot(frame, e)}><Icon size="1.1em" strokeWidth={1.5} /><span class="device-label">{SIZES[frame.size].label}</span>{#if showSize}<em>{SIZES[frame.size].width ?? frame.width}×{shownHeight(frame, SIZES[frame.size].height, pageView.height)}</em>{/if}</span>
  {/snippet}
  {#snippet card(frame: CanvasFrame)}
    {#if frame.variant}<b>{frame.variant.label}</b><span>{noteOf(frame)}</span>{:else}<b>{externalLabel(frame.route)}</b><span>{frame.target === null ? 'Dynamic route' : dimsOf(frame)}</span>{/if}
    {#if frame.target === null}<div class="manual"><ExampleField pattern={frame.route} onadd={(path) => onadd(frame.route, path)} /></div>{/if}
  {/snippet}
</CanvasShell>

<SiteChecks pages={checkPages} {base} {changed} {moving} />

<style>
  :global(.canvas[data-testid='pages-canvas']) {
    --canvas-bg: var(--ui-canvas-bg);
    --canvas-dot: var(--ui-canvas-dot);
  }






  .placeholder-flows {
    position: absolute;
    top: 0;
    left: 0;
    opacity: 0.35;
    pointer-events: none;
    user-select: none;
  }

  .offer {
    position: absolute;
    height: 28px;
    padding: 0 14px;
    border: 0;
    border-radius: 14px;
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-size: 14px;
    cursor: pointer;
    pointer-events: auto;
    transform: translate(-50%, -100%) scale(calc(1 / var(--zoom))) translateY(-6px);
    transform-origin: 50% 100%;
  }

  .frame-tools {
    position: absolute;
    top: 0;
    left: 0;
    pointer-events: none;
  }

  .extra-placeholder {
    position: absolute;
    display: grid;
    place-items: center;
    border: calc(1.5px / var(--zoom)) dashed color-mix(in srgb, var(--ui-text) 20%, transparent);
    border-radius: 10px;
    background: color-mix(in srgb, var(--ui-panel) 45%, transparent);
    pointer-events: none;
  }

  .extra-enable {
    padding: 0.6em 1.2em;
    border: calc(1px / var(--zoom)) solid color-mix(in srgb, var(--ui-text) 16%, transparent);
    border-radius: var(--ui-radius-full);
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: calc(13px / var(--zoom));
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    pointer-events: auto;
  }

  .extra-enable:hover {
    background: var(--ui-accent);
    border-color: var(--ui-accent);
    color: #fff;
  }

  .extra-close {
    position: absolute;
    transform: translateX(-50%);
    width: calc(28px / var(--zoom));
    height: calc(28px / var(--zoom));
    padding: 0;
    display: grid;
    place-items: center;
    border: calc(1px / var(--zoom)) solid color-mix(in srgb, var(--ui-text) 16%, transparent);
    border-radius: var(--ui-radius-full);
    background: var(--ui-panel);
    color: var(--ui-text);
    cursor: pointer;
    pointer-events: auto;
  }

  .extra-close :global(svg) {
    width: calc(14px / var(--zoom));
    height: calc(14px / var(--zoom));
  }

  .extra-close:hover {
    background: var(--ui-accent);
    border-color: var(--ui-accent);
    color: #fff;
  }

  .device-name {
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
  }

  .device-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .device-name em {
    flex: none;
    color: var(--ui-text-3, var(--ui-text-2));
    font-style: normal;
    opacity: 0.7;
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

  :global(.canvas.scrolling .pick),
  :global(.canvas.scrolling .spacing-layer),
  :global(.canvas.scrolling .markers) {
    opacity: 0;
  }

  :global([data-in-page]) {
    opacity: 0 !important;
    transition: none !important;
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
    background: color-mix(in srgb, var(--sh-warm, #ff5100) 22%, transparent);
    color: var(--sh-warm, #ff5100);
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
  .comment-pin {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1.5px solid #fff;
    border-radius: var(--ui-radius-full);
    background: var(--sh-warm, #ff5100);
    color: #fff;
    font: inherit;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
  }
</style>
