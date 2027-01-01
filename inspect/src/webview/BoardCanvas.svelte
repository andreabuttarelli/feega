<script lang="ts">
  import { paintValue } from './css-value';
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import CornerDownRight from '@lucide/svelte/icons/corner-down-right';
  import MinusIcon from '@lucide/svelte/icons/minus';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Download from '@lucide/svelte/icons/download';
  import PanelTop from '@lucide/svelte/icons/panel-top';
  import { untrack } from 'svelte';
  import { BRIDGE_READY } from '../messages';
  import { BoardReach } from './board-reach';
  import { Size } from './sizes';
  import { Phase, appIsDown, boxOfDevice, holdsPicture, noteOf, viewOf as viewStateOf } from './board-view';
  import { loadViewTrees, ownContent, rememberPicture, rememberedPicture, remembered, painted, refreshViewTrees, rereadWaiting, retryTree, woke, reset, returned, runHeld, saveState, startUsing, stopUsing, views } from './board-view.svelte';
  import { type FrameSize } from '../../../packages/boards/src/frame';
  import { sourceOf } from '../../../packages/boards/src/frame-flavor';
  import { extOfImage } from '../../../packages/boards/src/kinds';
  import { toHost } from './host';
  import { ServerState, ToHost } from '../messages';
  import { ItemKind, hull, type Box, type Board, type Item } from '../../../packages/boards/src/model';
  import { Route, Side, connectorPath, endPoint, nearestSide, parseConnector, serializeConnector, type ConnectorContent, type ConnectorEnd } from '../../../packages/boards/src/connector';
  import { FILLS, SHAPES, ShapeId, blankShape, parseShape, serializeShape, FillId } from '../../../packages/boards/src/shape';
  import type { Pick } from '../messages';
  import CanvasShell from './CanvasShell.svelte';
  import { CardState, type MountStatus } from './canvas-card';
  import { restsNow } from './frame-rest';
  import { insideTile, tilesOf, type Tile } from './board-frame';
  import { labelRoom } from './board-label';
  import type { Bounds } from './canvas-layout';
  import type { Snippet } from 'svelte';
  import type { CanvasView } from './canvas-view';
  import { GRIPS, Grip, MIN_SIZE, dragged, draggedKeeping, type Resize } from './board-drag';
  import { naturalOf, visibleBox } from './board-picture';
  import { firstSize } from '../../../packages/boards/src/picture';
  import { resizedBox } from './board-area';
  import { GRIP_AT, gripsFor } from './board-grips';
  import { beginResize, endResize, heardSize, hugArea } from './board-area.svelte';
  import { sidesOf } from './board-area';
  import ComponentHandles from './ComponentHandles.svelte';
  import { inside, rectOf } from './board-edit';
  import { Align, Axis, Layer, align, distribute, isNudgeKey, layered, nudged } from './board-arrange';
  import { VIEWS } from './board-kinds';
  import { isFrame } from './board-tab';
  import { KeyAction, KeyFrom, canvasTakes, keyActionOf, pastedItem } from './board-keys';
  import { NEW_TEXT } from './board-focus';
  import { isShown } from './board-area-shown';
  import { MOVING_PICTURE, sheetOf } from './board-offer';
  import { Reveal, naturals, addAppView, addItem, editItems, type Fresh, addLink, boards, checkpoint, duplicate, flaggedIds, openUrl, place, redo, rememberView, removeItems, renameItem, reorder, resume, revealItem, shelve, undo, unshelve, writeContent } from './boards-state.svelte';
  import { isTyping, isWhole, showsAny } from './canvas-view';
  import { SHELF_MARK } from './board-shelf';
  import type { ComponentRow } from '../host/component-list';
  import { addComponent, chooseAt, componentView, heardComponent } from './board-component.svelte';
  import { missingNote } from './board-component';
  import BoardArrange from './BoardArrange.svelte';
  import BoardStart from './BoardStart.svelte';
  import { pagesShown } from './app-state.svelte';
  import { Place } from '../agents/agent-place-kind';
  import AgentCursors from './AgentCursors.svelte';
  import { placeSpots, whoIs, type AgentCursorView } from './agent-place';
  import { spots, type Spot } from './agent-spots.svelte';
  import { lookBook } from './look-book.svelte';
  import { roster } from './roster.svelte';
  import { boardTools, type DiagramPick, type PageChoice } from './board-tools.svelte';
  import { provideBoxes } from './board-boxes';
  import { dragIds, fillChanges, isSectionItem, wireBoxes } from './board-diagram';
  import { PHONE_FIT_INSETS, PHONE_ITEM_INSETS, closeUp } from './phone-board';
  import type { Rect } from './board-float';
  import { draggedComponent } from './component-picker';
  import { prototypeOf } from '../../../packages/boards/src/prototype';
  import PrototypeBar from './PrototypeBar.svelte';
  import PrototypeNotes from './PrototypeNotes.svelte';
  import { judged, variantUrlsOf, NO_REVIEW, type Reviewing } from './prototype-view';
  import { Drawn, PICTURED_KINDS, drawnFrom, pictureScale } from '../../../packages/boards/src/saved-picture';
  import { keepPicture, loadPictures, nextToPicture, pictures, savedOf, skipPicture, whenIdle } from './board-pictures.svelte';
  import { drawFrame, drawingOf, drawings, needsDrawing, redrawFrames } from './board-drawings.svelte';

  type Props = { review?: Reviewing; phone?: boolean; pages: PageChoice[]; changed: { files: string[] } | null; board: Board; focus: string | null; base: string | null; picked: Pick | null; onpick: (at: { x: number; y: number } | null) => void; onlit: (at: { x: number; y: number } | null) => void; onexport: (id: string, scale: number) => void | Promise<void>; onedit: (at: { x: number; y: number }) => void; components: ComponentRow[]; app: ServerState; generation?: number; only?: string | null; onalone?: ((id: string) => void) | null; reach?: BoardReach; sealed?: string[]; fitFile?: (file: File) => Promise<File>; people?: Snippet<[CanvasView]>; onpoint?: (at: { x: number; y: number } | null) => void };

  let { review = NO_REVIEW, phone = false, pages, changed, board, focus, base, picked, onpick, onlit, onexport, onedit, components, app, generation = 0, only = null, onalone = null, reach = BoardReach.Project, sealed = [], fitFile = async (file) => file, people, onpoint = () => undefined }: Props = $props();

  const hosted = $derived(reach === BoardReach.Project);
  const PRIMARY_BUTTON = 0;
  const HTML_FRAME = '.html';
  const APP_BACK_STEADY_MS = 2500;
  const FRAME_GAP = 120;
  const FOCUS_PAD = 220;
  const NAMED_KINDS = new Set([ItemKind.Frame, ItemKind.View, ItemKind.Component]);
  const FIT_PAD = 80;
  const alone = $derived(only !== null);
  const items = $derived(only === null ? board.items : board.items.filter((one) => one.id === only));
  const boxes = $derived<Record<string, Box>>(Object.fromEntries(board.items.map((one) => [one.id, { x: one.x, y: one.y, w: one.w, h: one.h }])));
  const sections = $derived(items.filter(isSectionItem));
  const drawn = $derived([...sections, ...items.filter((one) => !isSectionItem(one))]);
  const wires = $derived(items.filter((one) => one.kind === ItemKind.Connector).flatMap((item) => {
    const content = parseConnector(item.content);
    if (!content) {
      return [];
    }
    const path = connectorPath(content, boxes);

    return [{ item, content, path, fromAt: endPoint(content.from, boxes), toAt: endPoint(content.to, boxes) }];
  }));

  provideBoxes(() => boxes);
  const fitPad = $derived(phone || alone ? 0 : FIT_PAD);
  const DESKTOP_INSETS = { top: 56, right: 48, bottom: 100, left: 48 };
  const ALONE_INSETS = { ...DESKTOP_INSETS, top: 84 };
  const FIT_INSETS = $derived(phone ? PHONE_FIT_INSETS : only === null ? DESKTOP_INSETS : ALONE_INSETS);
  const EMPTY_WORLD: Bounds = { x: 0, y: 0, width: 1200, height: 700 };
  const MOVE_THRESHOLD_PX = 3;

  const revealedAtMount = untrack(() => boards.reveal?.tick ?? 0);
  let shell = $state<{ revealed: (key: string) => boolean; reported: (key: string) => boolean; photograph: (key: string, scale: number) => Promise<string | null>; focusOn: (target: Bounds) => void; revealOn: (target: Bounds) => void; fitAll: () => void; fitStart: () => void; glideBy: (next: (view: CanvasView, size: { w: number; h: number }) => CanvasView) => void; pictured: (key: string) => boolean; topOf: (worldY: number) => number; seed: (key: string, picture: string) => void; retryPicture: (key: string) => void } | null>(null);
  let plane = $state<HTMLDivElement | null>(null);
  let canvasEl = $state<HTMLElement | null>(null);
  let editingId = $state<string | null>(null);
  let placing = $state<DiagramPick | null>(null);
  let draft = $state<ConnectorContent | null>(null);
  let placePreview = $state<Box | null>(null);
  let marquee = $state<Box | null>(null);
  let gesturing = $state(false);
  let camera = $state<{ moving: boolean; view: CanvasView; w: number; h: number }>({ moving: false, view: { scale: 1, x: 0, y: 0 }, w: 0, h: 0 });
  let pointer: { x: number; y: number } | null = null;
  let planeRect: DOMRect | null = null;
  const readPlaneRect = () => (planeRect = plane ? plane.getBoundingClientRect() : null);

  $effect(() => {
    canvasEl = plane?.closest<HTMLElement>('[data-scale]') ?? null;
    planeRect = null;
  });

  $effect(() => {
    void camera.view;
    void camera.w;
    void camera.h;
    planeRect = null;
  });

  $effect(() => {
    window.addEventListener('resize', readPlaneRect);
    return () => window.removeEventListener('resize', readPlaneRect);
  });

  const selected = $derived(new Set(boards.selected));
  const moves = (key: string): boolean => board.items.find((one) => one.id === key)?.content.includes(MOVING_PICTURE) === true;
  const restsFrame = (key: string) => !moves(key) && restsNow(key, { active: selected.has(key) || views.using === key || boards.inside === key ? key : null, hovered: boards.hover, waking: views.runs[key]?.phase === Phase.Replaying, playing: false, moving: false });
  const prototype = $derived(prototypeOf(board));
  const directions = $derived(prototype ? judged(prototype, review) : []);
  const variantUrls = $derived(variantUrlsOf(review, base));
  const variantKey = $derived(JSON.stringify(variantUrls));
  const tiles = $derived(tilesOf(items, board.id, base, alone ? [] : flaggedIds(board, 'hidden'), variantUrls));
  const tileOf = (key: string): Tile | undefined => tiles.find((one) => one.key === key);
  const SIZE_EPSILON = 0.5;
  const FRAME_LIVE_CAP = 6;
  const PAGES_LOADING = 2;
  const FRAME_MIN_LIVE_PX = 240;
  const shape = (item: Item): Box => visibleBox(item, naturals[item.id] ?? null);
  const shown = $derived(items.filter((one) => alone || !one.hidden).map(shape));
  const spread = $derived(hull(shown));
  const pad = (box: Box, by: number): Bounds => ({ x: box.x - by, y: box.y - by, width: box.w + 2 * by, height: box.h + 2 * by });
  const whole = $derived<Bounds>(spread ? pad(spread, fitPad) : EMPTY_WORLD);
  const start = $derived.by<Bounds>(() => {
    if (alone) {
      return whole;
    }
    const one = board.items.find((it) => it.id === untrack(() => focus));

    const shown = untrack(() => boards.shown);
    if (shown?.board === board.id) {
      return pad(shown.box, fitPad);
    }

    return one ? pad(shape(one), FOCUS_PAD) : whole;
  });

  const focused = $derived(board.items.find((one) => one.id === untrack(() => focus)) ?? null);

  const scaleOf = (): number => Number(canvasEl?.dataset.scale ?? 1);

  function worldOf(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const origin = planeRect ?? readPlaneRect()!;
    const scale = scaleOf();

    return { x: (e.clientX - origin.left) / scale, y: (e.clientY - origin.top) / scale };
  }

  function centre(): { x: number; y: number } {
    const box = canvasEl!.getBoundingClientRect();
    const free = { x: FIT_INSETS.left, y: FIT_INSETS.top, w: box.width - FIT_INSETS.left - FIT_INSETS.right, h: box.height - FIT_INSETS.top - FIT_INSETS.bottom };

    return worldOf({ clientX: box.left + free.x + free.w / 2, clientY: box.top + free.y + free.h / 2 });
  }

  const landing = () => pointer ?? centre();

  const revealIfHidden = (id: string | null) => id && revealItem(id);

  function choose(id: string, additive: boolean) {
    if (additive) {
      boards.selected = selected.has(id) ? boards.selected.filter((one) => one !== id) : [...boards.selected, id];
      return;
    }
    selected.has(id) || (boards.selected = [id]);
  }

  let touched: string | null = null;

  function tapped(item: Item) {
    const tap = touched === item.id;
    tap && choose(item.id, false);
    tap && phone && revealItem(item.id);
    touched = null;
  }

  function grab(item: Item, grip: Grip, e: PointerEvent) {
    if (e.button !== PRIMARY_BUTTON || editingId === item.id) {
      return;
    }
    if (item.locked) {
      e.stopPropagation();
      choose(item.id, e.shiftKey);

      return;
    }
    if (alone && grip === Grip.Move) {
      e.stopPropagation();
      choose(item.id, false);

      return;
    }
    if (e.pointerType === 'touch' && grip === Grip.Move) {
      touched = item.id;
      return;
    }
    e.stopPropagation();
    choose(item.id, e.shiftKey && grip === Grip.Move);
    readPlaneRect();
    const itemById = new Map(board.items.map((one) => [one.id, one]));
    const moveIds = new Set(dragIds(board.items, item.id, boards.selected));
    const moving = board.items.filter((one) => moveIds.has(one.id));
    const live = (one: Item): Item => itemById.get(one.id) ?? one;
    const from = { x: e.clientX, y: e.clientY, scale: scaleOf(), boxes: moving.map((one) => ({ id: one.id, ...shape(one) })) };
    const target = e.currentTarget as HTMLElement;
    const resizes = item.kind === ItemKind.Component && grip !== Grip.Move ? grip : null;
    let moved = false;
    let grabRaf = 0;
    let pending: { x: number; y: number; shiftKey: boolean } | null = null;
    const flushGrab = () => {
      grabRaf = 0;
      if (!pending) {
        return;
      }
      const { x, y, shiftKey } = pending;
      pending = null;
      const dx = (x - from.x) / from.scale;
      const dy = (y - from.y) / from.scale;
      if (!moved) {
        checkpoint(board.id);
        moved = true;
        resizes && beginResize(item, resizes);
        gesturing = true;
      }
      for (const box of from.boxes) {
        const entry = itemById.get(box.id);
        if (!entry) {
          continue;
        }
        const next = grip === Grip.Move ? { x: box.x + dx, y: box.y + dy } : (resizes ? resizedBox(box, grip, dx, dy, shiftKey) : resizerFor(entry)(box, grip, dx, dy));
        Object.assign(entry, next);
      }
    };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < MOVE_THRESHOLD_PX) {
        return;
      }
      pending = { x: ev.clientX, y: ev.clientY, shiftKey: ev.shiftKey };
      if (!grabRaf) {
        grabRaf = requestAnimationFrame(flushGrab);
      }
    };
    const end = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', end);
      target.removeEventListener('pointercancel', end);
      if (grabRaf) {
        cancelAnimationFrame(grabRaf);
        grabRaf = 0;
      }
      flushGrab();
      gesturing = false;
      if (moved) {
        const movedIds = new Set(moving.map((one) => one.id));
        const placed = moving.map(live).map((one) => ({ id: one.id, ...shape(one) })).map(({ id, x, y, w, h }) => ({ id, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }));
        const touched = board.items.filter((one) => {
          if (one.kind !== ItemKind.Connector) {
            return false;
          }
          const content = parseConnector(one.content);

          return content !== null && ((content.from.item !== null && movedIds.has(content.from.item)) || (content.to.item !== null && movedIds.has(content.to.item)));
        }).map((one) => one.id);
        place(board.id, [...placed, ...wireBoxes(board.items, touched)], false);
      }
      moved && resizes && endResize(board.id, live(item), resizes);
    };
    target.setPointerCapture(e.pointerId);
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  }

  const WIRE_HIT_PX = 12;
  const WIRE_HANDLE_PX = 6;
  const WIRE_SIDES = [Side.N, Side.E, Side.S, Side.W];

  const frameOf = (box: Box): Box => ({ x: box.x - 1, y: box.y - 1, w: Math.max(1, box.w) + 2, h: Math.max(1, box.h) + 2 });

  function itemUnder(clientX: number, clientY: number, exclude: string | null): Item | null {
    if (typeof document.elementsFromPoint !== 'function') {
      return null;
    }
    for (const element of document.elementsFromPoint(clientX, clientY)) {
      const holder = element.closest?.('[data-item]');
      const id = holder?.getAttribute('data-item') ?? null;
      if (!id || id === exclude) {
        continue;
      }
      const found = board.items.find((one) => one.id === id);
      if (found && found.kind !== ItemKind.Connector) {
        return found;
      }
    }

    return null;
  }

  const endAt = (target: Item | null, at: { x: number; y: number }): ConnectorEnd => (target ? { item: target.id, side: nearestSide({ x: target.x, y: target.y, w: target.w, h: target.h }, at), x: at.x, y: at.y } : { item: null, side: null, x: at.x, y: at.y });

  function wired(item: Item, e: PointerEvent) {
    if (e.button !== PRIMARY_BUTTON) {
      return;
    }
    e.stopPropagation();
    choose(item.id, e.shiftKey);
  }

  function startWire(item: Item, side: Side, e: PointerEvent) {
    if (e.button !== PRIMARY_BUTTON) {
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    readPlaneRect();
    const from: ConnectorEnd = { item: item.id, side, x: 0, y: 0 };
    const startPoint = endPoint(from, boxes);
    const origin = { x: e.clientX, y: e.clientY };
    draft = { from, to: { item: null, side: null, x: startPoint.x, y: startPoint.y }, route: Route.Elbow, label: '', startArrow: false, endArrow: true };
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) < MOVE_THRESHOLD_PX) {
        return;
      }
      moved = true;
      const at = worldOf(ev);
      const target = itemUnder(ev.clientX, ev.clientY, item.id);
      draft = { ...draft!, to: endAt(target, at) };
    };
    const finish = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      const content = draft;
      draft = null;
      if (!moved || !content) {
        return;
      }
      const at = worldOf(ev);
      const target = itemUnder(ev.clientX, ev.clientY, item.id);
      const final = { ...content, to: endAt(target, at) };
      const box = connectorPath(final, boxes).box;
      const id = addItem(board.id, { kind: ItemKind.Connector, content: serializeConnector(final), box, ext: 'json' });
      id && revealIfHidden(id);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  function startEndDrag(item: Item, which: 'from' | 'to', e: PointerEvent) {
    if (e.button !== PRIMARY_BUTTON) {
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    readPlaneRect();
    const initial = parseConnector(item.content);
    if (!initial) {
      return;
    }
    const origin = { x: e.clientX, y: e.clientY };
    let content = initial;
    let moved = false;
    const apply = (ev: PointerEvent) => {
      const at = worldOf(ev);
      const target = itemUnder(ev.clientX, ev.clientY, item.id);
      const end = endAt(target, at);
      content = which === 'from' ? { ...content, from: end } : { ...content, to: end };
      writeContent(board.id, item.id, serializeConnector(content));
    };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) < MOVE_THRESHOLD_PX) {
        return;
      }
      if (!moved) {
        moved = true;
        checkpoint(board.id);
      }
      apply(ev);
    };
    const finish = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      if (!moved) {
        return;
      }
      apply(ev);
      place(board.id, wireBoxes(board.items, [item.id]), false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  function cancelPlacing() {
    placing = null;
    draft = null;
    placePreview = null;
  }

  function placeShape(shape: ShapeId, start: { x: number; y: number }, at: { x: number; y: number }, dragged: boolean) {
    const spec = SHAPES[shape];
    const content = serializeShape(blankShape(shape));
    const rect = rectOf(start, at);
    const box = dragged && rect.w >= MIN_SIZE && rect.h >= MIN_SIZE ? rect : null;
    const id = addItem(board.id, { kind: ItemKind.Shape, content, ...(box ? { box } : { at: start, size: spec.defaultSize }), ext: 'json' });
    const made = id ? board.items.find((one) => one.id === id) : null;
    made && edit(made);
    id && revealIfHidden(id);
  }

  function placeConnector(route: Route, start: { x: number; y: number }, at: { x: number; y: number }, dragged: boolean) {
    const from = dragged ? start : { x: start.x - SHAPES[ShapeId.Rect].defaultSize.w / 2, y: start.y };
    const to = dragged ? at : { x: start.x + SHAPES[ShapeId.Rect].defaultSize.w / 2, y: start.y };
    const content: ConnectorContent = { from: { item: null, side: null, x: from.x, y: from.y }, to: { item: null, side: null, x: to.x, y: to.y }, route, label: '', startArrow: false, endArrow: route === Route.Elbow };
    const box = connectorPath(content, boxes).box;
    const id = addItem(board.id, { kind: ItemKind.Connector, content: serializeConnector(content), box, ext: 'json' });
    const made = id ? board.items.find((one) => one.id === id) : null;
    made && edit(made);
    id && revealIfHidden(id);
  }

  function placingDown(e: PointerEvent): boolean {
    if (!placing || e.button !== PRIMARY_BUTTON) {
      return false;
    }
    const target = e.target as Element | null;
    if (!target?.closest?.('[data-testid=board-canvas]') || target.closest?.('button,input,textarea,select,[contenteditable],[role=toolbar]')) {
      return false;
    }
    e.preventDefault();
    e.stopPropagation();
    const eat = (ev: MouseEvent) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    window.addEventListener('click', eat, { capture: true, once: true });
    readPlaneRect();
    const pick = placing;
    const start = worldOf(e);
    const origin = { x: e.clientX, y: e.clientY };
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (placing !== pick) {
        return;
      }
      if (!moved && Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) < MOVE_THRESHOLD_PX) {
        return;
      }
      moved = true;
      const at = worldOf(ev);
      if (pick.kind === 'shape') {
        placePreview = rectOf(start, at);
        return;
      }
      const content: ConnectorContent = { from: { item: null, side: null, x: start.x, y: start.y }, to: { item: null, side: null, x: at.x, y: at.y }, route: pick.route, label: '', startArrow: false, endArrow: pick.route === Route.Elbow };
      draft = content;
    };
    const finish = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 0);
      if (placing !== pick) {
        return;
      }
      const at = worldOf(ev);
      if (pick.kind === 'shape') {
        placeShape(pick.shape, start, at, moved);
      } else {
        placeConnector(pick.route, start, at, moved);
      }
      cancelPlacing();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);

    return true;
  }

  function outsideEdit(e: PointerEvent) {
    if (editingId === null) {
      return;
    }
    const holder = (e.target as Element | null)?.closest?.('[data-item]');
    if (holder?.getAttribute('data-item') === editingId) {
      return;
    }
    editingId = null;
  }

  function downCapture(e: PointerEvent) {
    outsideEdit(e);
    placing && placingDown(e);
  }

  function setFill(fill: FillId) {
    editItems(board.id, fillChanges(board.items, selectedShapes.map((one) => one.id), fill));
  }

  function setRoute(route: Route) {
    editItems(board.id, selectedWires.flatMap((one) => {
      const content = parseConnector(one.content);

      return content && content.route !== route ? [{ id: one.id, content: serializeConnector({ ...content, route }) }] : [];
    }));
  }

  function setArrow(which: 'start' | 'end', on: boolean) {
    editItems(board.id, selectedWires.flatMap((one) => {
      const content = parseConnector(one.content);
      if (!content) {
        return [];
      }
      const current = which === 'start' ? content.startArrow : content.endArrow;
      if (current === on) {
        return [];
      }
      const next = which === 'start' ? { ...content, startArrow: on } : { ...content, endArrow: on };

      return [{ id: one.id, content: serializeConnector(next) }];
    }));
  }

  const resizerFor = (item: Item) => (item.kind === ItemKind.Image ? draggedKeeping : dragged);

  function sweep(e: PointerEvent) {
    if ((e.target as Element).classList.contains('hit')) {
      return;
    }
    readPlaneRect();
    const base = e.shiftKey ? boards.selected : [];
    const from = worldOf(e);
    const origin = { x: e.clientX, y: e.clientY };
    let moved = false;
    let sweepRaf = 0;
    let pending: { clientX: number; clientY: number } | null = null;
    editingId = null;
    const flushSweep = () => {
      sweepRaf = 0;
      if (!pending) {
        return;
      }
      const next = pending;
      pending = null;
      moved = true;
      marquee = rectOf(from, worldOf(next));
      boards.selected = [...new Set([...base, ...inside(items.filter((one) => !isSectionItem(one)).map((one) => ({ id: one.id, ...shape(one) })), marquee)])];
    };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) < MOVE_THRESHOLD_PX) {
        return;
      }
      pending = { clientX: ev.clientX, clientY: ev.clientY };
      if (!sweepRaf) {
        sweepRaf = requestAnimationFrame(flushSweep);
      }
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (sweepRaf) {
        cancelAnimationFrame(sweepRaf);
        sweepRaf = 0;
      }
      flushSweep();
      marquee = null;
      moved || (boards.selected = base);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  function frameStatus(key: string, report: MountStatus) {
    heardComponent(board.id, key, report);
    const one = tileOf(key)?.item;
    if (one?.kind === ItemKind.Component && report.kind === 'ready') {
      heardSize(board.id, one, report, base);
      return;
    }
    if (!one || one.kind !== ItemKind.Frame || report.kind !== 'ready' || !report.size) {
      return;
    }
    const { width, height } = report.size;
    if (Math.abs(one.w - width) > SIZE_EPSILON || Math.abs(one.h - height) > SIZE_EPSILON) {
      place(board.id, [{ id: one.id, x: one.x, y: one.y, w: width, h: height }], false);
    }
  }

  const hugGrip = (item: Item, grip: Resize) => hugArea(board.id, item, sidesOf(grip));

  function enter(tile: Tile, e: MouseEvent) {
    if (tile.item.locked) {
      return;
    }
    const view = viewStateOf(tile.item);
    if (view?.variant) {
      review.onopen(view.variant, view.route);
      return;
    }
    if (boards.inside === tile.key) {
      const at = worldOf(e);
      onedit({ x: at.x - tile.item.x, y: at.y - tile.item.y });
      return;
    }
    boards.selected = [tile.key];
    boards.inside = tile.key;
    revealItem(tile.key, null, Reveal.Fit);
  }

  function leave() {
    boards.inside = null;
    onpick(null);
  }

  function aim(tile: Tile, e: MouseEvent) {
    if (boards.inside !== tile.key) {
      return;
    }
    const at = worldOf(e);
    onpick({ x: at.x - tile.item.x, y: at.y - tile.item.y });
    chooseAt(tile.item, { x: at.x - tile.item.x, y: at.y - tile.item.y });
  }

  function press(tile: Tile, e: PointerEvent) {
    if (boards.inside === tile.key) {
      return;
    }
    const at = worldOf(e);
    chooseAt(tile.item, { x: at.x - tile.item.x, y: at.y - tile.item.y });
    grab(tile.item, Grip.Move, e);
  }

  function pickComponent(row: ComponentRow) {
    revealIfHidden(addComponent(board.id, { file: row.file, name: row.name }));
  }

  function addFrame(size: FrameSize) {
    const support = boards.frames;
    if (!support?.ok) {
      return;
    }
    const frames = board.items.filter((one) => one.kind === ItemKind.Frame);
    const edge = hull(frames);
    const at = edge ? { x: edge.x + edge.w + FRAME_GAP + size.w / 2, y: edge.y + size.h / 2 } : landing();
    revealIfHidden(addItem(board.id, { kind: ItemKind.Frame, content: sourceOf(support.flavor, size), ext: support.ext, at, size: { w: size.w, h: size.h } }));
  }

  let renamingTile = $state<string | null>(null);

  function finishRename(e: Event, tile: Tile) {
    renamingTile === null || renameItem(board.id, tile.key, (e.currentTarget as HTMLInputElement).value);
    renamingTile = null;
  }


  function addView(route: string, device: Size) {
    const { w, h } = boxOfDevice(device);
    void addAppView(board.id, { route, device, size: { w, h }, at: landing() }).then((placed) => revealIfHidden(placed?.item ?? null));
  }

  let pagesDrawn = $state(false);

  const viewOf = (key: string): Item | undefined => board.items.find((one) => one.id === key && one.kind === ItemKind.View);

  const serverDown = $derived(appIsDown(app));

  const pictureOfTile = (tile: Tile) => savedOf(board.id, tile.key)?.picture ?? null;

  const drawnOf = (tile: Tile): Drawn => drawnFrom({ live: !serverDown && tile.target !== null, picture: pictureOfTile(tile) !== null });

  const mountPending = (tile: Tile): boolean => tile.item.kind !== ItemKind.View && shell?.reported(tile.key) !== true;

  const holding = (tile: Tile): boolean => holdsPicture({ run: views.runs[tile.key], pictured: shell?.pictured(tile.key) === true, down: serverDown }) || (pictureOfTile(tile) !== null && (drawnOf(tile) === Drawn.Picture || mountPending(tile)));

  const offline = (tile: Tile): boolean => tile.target === null || (serverDown && shell?.revealed(tile.key) !== true);

  const viewDrawn = (tile: Tile): boolean => views.runs[tile.key]?.phase === Phase.Ready && !variantUrls[tile.key];

  const liveDrawn = (tile: Tile): boolean => shell?.revealed(tile.key) === true && (tile.item.kind === ItemKind.View ? viewDrawn(tile) : shell.reported(tile.key));

  const stillBoard = $derived(!camera.moving && !gesturing && marquee === null && editingId === null && boards.inside === null && views.using === null && !serverDown);

  const picturedShape = $derived(JSON.stringify(items.filter((one) => PICTURED_KINDS.has(one.kind)).map((one) => [one.id, one.content, one.w, one.h])));

  $effect(() => {
    void changed;
    const id = board.id;
    picturedShape === '[]' || gesturing || untrack(() => void loadPictures(id));
  });

  const DRAWING_LIMIT_MS = 20000;
  let picturing = $state<string | null>(null);

  $effect(() => {
    if (!stillBoard || pictures.busy || picturing !== null) {
      return;
    }
    const tile = nextToPicture(board.id, tiles);

    return tile ? whenIdle(() => (picturing = tile.key)) : undefined;
  });

  $effect(() => {
    const key = picturing;
    if (key === null) {
      return;
    }
    const id = board.id;
    const limit = setTimeout(() => (skipPicture(id, key), (picturing = null)), DRAWING_LIMIT_MS);

    return () => clearTimeout(limit);
  });

  $effect(() => {
    const tile = picturing === null ? null : tileOf(picturing);
    if (!tile || !stillBoard || pictures.busy || !liveDrawn(tile)) {
      return;
    }
    const id = board.id;
    const photograph = async () => (await shell?.photograph(tile.key, pictureScale(tile.width, tile.height))) ?? null;

    return whenIdle(() => void keepPicture(id, tile.key, photograph).finally(() => (picturing = null)));
  });

  const inView = (tile: Tile): boolean => showsAny(camera.view, camera, [{ x: tile.item.x, y: tile.item.y, width: tile.item.w, height: tile.item.h }]);

  const drawable = (tile: Tile): boolean => {
    const saved = savedOf(board.id, tile.key);

    return tile.item.kind === ItemKind.Frame && saved !== null && (saved.picture === null || saved.older) && needsDrawing(board.id, tile.key, saved.stamp) && offline(tile) && inView(tile);
  };

  const nextDrawing = $derived(camera.moving || gesturing || drawings.busy || camera.w === 0 ? null : (tiles.find(drawable) ?? null));

  $effect(() => {
    void changed;
    untrack(redrawFrames);
  });

  $effect(() => {
    const tile = nextDrawing;
    if (!tile) {
      return;
    }
    const id = board.id;

    return whenIdle(() => void drawFrame(id, tile.key, tile.item.source, savedOf(id, tile.key)?.stamp ?? ''));
  });

  $effect(() => {
    if (serverDown) {
      views.serverDown = true;

      return;
    }
    const timer = setTimeout(() => returned(board, base), APP_BACK_STEADY_MS);

    return () => clearTimeout(timer);
  });

  $effect(() => {
    void board.id;
    void variantKey;
    views.variants = variantUrls;
    pagesDrawn && untrack(() => void loadViewTrees(board, base));
  });

  $effect(() => {
    void board.id;
    toHost({ kind: ToHost.BoardViewsShow, board: board.id });
  });

  $effect(() => {
    void remembered;
    for (const tile of tiles) {
      const picture = tile.item.kind === ItemKind.View ? rememberedPicture(board.id, tile.item) : null;
      picture && shell?.seed(tile.key, picture);
    }
  });

  $effect(() => {
    const touched = changed?.files.some((file) => !file.startsWith('.feega/'));
    touched && untrack(() => void refreshViewTrees(board, base));
  });

  const retriedAtMount = untrack(() => boards.retry?.tick ?? 0);

  $effect(() => {
    const retry = boards.retry;
    retry && retry.tick !== retriedAtMount && untrack(() => void retryTree(board, retry.id, base));
  });

  $effect(() => {
    const wake = () => document.visibilityState === 'visible' && void rereadWaiting(board, base);
    document.addEventListener('visibilitychange', wake);

    return () => document.removeEventListener('visibilitychange', wake);
  });

  function bridged(e: MessageEvent) {
    if (e.data?.type !== BRIDGE_READY || !e.source) {
      return;
    }
    const el = [...document.querySelectorAll<HTMLIFrameElement>('[data-testid=board-canvas] [data-key] iframe')].find((one) => one.contentWindow === e.source);
    const item = el && viewOf(el.closest('[data-key]')!.getAttribute('data-key')!);
    item && painted(board.id, item, el);
    item && woke(board.id, item, el);
  }

  const lastContent = new Map<string, string>();

  $effect(() => {
    for (const item of board.items.filter((one) => one.kind === ItemKind.View)) {
      const before = lastContent.get(item.id);
      lastContent.set(item.id, item.content);
      before !== undefined && before !== item.content && !ownContent.has(item.content) && untrack(() => reset(item.id));
    }
  });

  const lastHtml = new Map<string, string>();

  $effect(() => {
    for (const item of board.items.filter((one) => one.kind === ItemKind.Frame && one.source.endsWith(HTML_FRAME))) {
      const before = lastHtml.get(item.id);
      lastHtml.set(item.id, item.content);
      before !== undefined && before !== item.content && untrack(() => (views.reload[item.id] = (views.reload[item.id] ?? 0) + 1));
    }
  });

  const edit = (item: Item) => VIEWS[item.kind].editable && !sealed.includes(item.id) && ((boards.selected = [item.id]), (editingId = item.id));

  function addEditing(fresh: Fresh) {
    const id = addItem(board.id, fresh);
    const made = board.items.find((item) => item.id === id);
    made && edit(made);
    revealIfHidden(id);
  }

  async function readFile(given: File, at: { x: number; y: number }) {
    const file = await fitFile(given);
    const ext = extOfImage(file.name) ?? file.type.replace('image/', '').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') {
        return;
      }
      const natural = await naturalOf(reader.result);
      addItem(board.id, { kind: ItemKind.Image, content: reader.result, ext, at, ...(natural && { size: firstSize(natural) }) });
    };
    reader.readAsDataURL(file);
  }

  function dropped(e: DragEvent) {
    if (alone || !(e.target as HTMLElement | null)?.closest?.('[data-testid=board-canvas]')) {
      return;
    }
    e.preventDefault();
    const at = worldOf(e);
    const dragged = e.dataTransfer ? draggedComponent(e.dataTransfer) : null;
    if (dragged) {
      addComponent(board.id, dragged, at);

      return;
    }
    [...(e.dataTransfer?.files ?? [])].filter((file) => file.type.startsWith('image/')).forEach((file) => readFile(file, at));
    const text = e.dataTransfer?.getData('text/plain') ?? '';
    text && addPasted(text, at);
  }

  function addPasted(text: string, at: { x: number; y: number }) {
    const made = pastedItem(text);
    made && addItem(board.id, { ...made, at });
  }

  const LIT_THROTTLE_MS = 80;
  let litAt = 0;
  let litOn = false;

  function lit(host: Tile | undefined) {
    const inHost = host && pointer && pointer.x >= host.x && pointer.x <= host.x + host.width && pointer.y >= host.y && pointer.y <= host.y + host.height;
    if (!inHost) {
      litOn && onlit(null);
      litOn = false;

      return;
    }
    if (performance.now() - litAt < LIT_THROTTLE_MS) {
      return;
    }
    litAt = performance.now();
    litOn = true;
    onlit({ x: pointer!.x - host.x, y: pointer!.y - host.y });
  }

  let trackRaf = 0;
  let trackPending: { over: HTMLElement | null; clientX: number; clientY: number } | null = null;

  function flushTrack() {
    trackRaf = 0;
    if (!trackPending) {
      return;
    }
    const { over, clientX, clientY } = trackPending;
    trackPending = null;
    pointer = over?.closest?.('[data-testid=board-canvas]') && !over.closest('[data-testid=strip]') ? worldOf({ clientX, clientY }) : null;
    onpoint(pointer);
    boards.inside && lit(tileOf(boards.inside));
  }

  function tracked(e: PointerEvent) {
    trackPending = { over: e.target as HTMLElement | null, clientX: e.clientX, clientY: e.clientY };
    if (!trackRaf) {
      trackRaf = requestAnimationFrame(flushTrack);
    }
  }

  $effect(() => () => {
    if (trackRaf) {
      cancelAnimationFrame(trackRaf);
      trackRaf = 0;
    }
  });

  function copied(e: ClipboardEvent) {
    if (isTyping(e.target as HTMLElement | null) || !shelve(board.id, boards.selected)) {
      return;
    }
    e.preventDefault();
    e.clipboardData?.setData('text/plain', SHELF_MARK);
  }

  function pasted(e: ClipboardEvent) {
    if (alone) {
      return;
    }
    const image = [...(e.clipboardData?.files ?? [])].find((file) => file.type.startsWith('image/'));
    const field = e.target as HTMLElement | null;
    const inTitle = Boolean(image) && field?.matches?.(BOARD_TITLE_FIELD);
    if (isTyping(field) && !inTitle) {
      return;
    }
    inTitle && field?.blur();
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (text === SHELF_MARK) {
      e.preventDefault();
      unshelve(board.id, landing());

      return;
    }
    if (!image && !text.trim()) {
      return;
    }
    e.preventDefault();
    image ? readFile(image, landing()) : addPasted(text, landing());
  }

  const BOARD_TITLE_FIELD = '[data-testid=board-rename]';

  function duplicateSelected() {
    duplicate(board.id, boards.selected);
    alone && boards.selected[0] && onalone?.(boards.selected[0]);
  }

  const KEY_RUN: Record<KeyAction, () => void> = {
    [KeyAction.Delete]: () => removeItems(board.id, boards.selected),
    [KeyAction.Duplicate]: duplicateSelected,
    [KeyAction.Undo]: () => undo(board.id),
    [KeyAction.Redo]: () => redo(board.id),
    [KeyAction.All]: () => (boards.selected = items.map((one) => one.id)),
    [KeyAction.Clear]: () => (boards.inside ? leave() : (boards.selected = [])),
    [KeyAction.Front]: () => stack(Layer.Front),
    [KeyAction.Back]: () => stack(Layer.Back)
  };

  const NEEDS_SELECTION = new Set([KeyAction.Delete, KeyAction.Duplicate, KeyAction.Clear, KeyAction.Front, KeyAction.Back]);

  const STACKING = new Set([KeyAction.Front, KeyAction.Back]);

  const movable = (): Item[] => board.items.filter((one) => selected.has(one.id) && !one.locked);
  const boxOf = (item: Item) => ({ id: item.id, ...shape(item) });

  function arrange(boxes: ({ id: string } & Box)[]) {
    boxes.length && place(board.id, boxes.map(({ id, x, y, w, h }) => ({ id, x: Math.round(x), y: Math.round(y), w, h })), true);
  }

  const alignTo = (to: Align) => arrange(align(movable().map(boxOf), to));
  const spreadOut = (axis: Axis) => arrange(distribute(movable().map(boxOf), axis));
  const stack = (to: Layer) => reorder(board.id, layered(board.items.map((one) => one.id), boards.selected, to));

  function nudge(e: KeyboardEvent) {
    e.preventDefault();
    e.stopPropagation();
    arrange(movable().map((one) => nudged(boxOf(one), e.key, e.shiftKey)));
  }

  $effect(() => {
    if (boards.inside !== null && !(boards.selected.length === 1 && boards.selected[0] === boards.inside)) {
      leave();
    }
  });

  function keys(e: KeyboardEvent) {
    if (isTyping(e.target as HTMLElement | null)) {
      return;
    }
    if (placing && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cancelPlacing();

      return;
    }
    if (isNudgeKey(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey && boards.selected.length > 0 && boards.inside === null && !alone) {
      nudge(e);
      return;
    }
    const action = keyActionOf(e);
    const from = (e.target as HTMLElement | null)?.closest?.('[role=tree]') ? KeyFrom.Tree : KeyFrom.Canvas;
    if (!action || (alone && STACKING.has(action)) || (NEEDS_SELECTION.has(action) && boards.selected.length === 0) || !canvasTakes(action, { from, inside: boards.inside !== null })) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    KEY_RUN[action]();
  }

  $effect(() => {
    window.addEventListener('keydown', keys, true);

    return () => window.removeEventListener('keydown', keys, true);
  });

  $effect(() => {
    const target = boards.reveal?.tick === revealedAtMount ? null : boards.reveal;
    const one = target && untrack(() => items.find((it) => it.id === target.id));
    const box = one && (target.rect ?? one);
    const canvas = shell;
    box && canvas && untrack(() => (target?.mode === Reveal.Fit ? canvas.focusOn(pad(box, 0)) : phone ? canvas.glideBy((view, size) => closeUp(view, size, pad(box, 0), PHONE_ITEM_INSETS)) : canvas.revealOn(pad(box, 0))));
  });

  const CURSOR_EDGE_PX = 12;
  let agentCursors = $state.raw<AgentCursorView[]>([]);

  async function agentWhere(spot: Spot) {
    if (spot.place !== Place.Board || spot.id !== board.id || (alone && spot.item !== only)) {
      return null;
    }
    const item = board.items.find((one) => one.id === spot.item);
    if (item) {
      return { x: item.x + item.w - CURSOR_EDGE_PX, y: item.y + item.h - CURSOR_EDGE_PX };
    }
    const all = hull(board.items);

    return all ? { x: all.x + all.w / 2, y: all.y + all.h + CURSOR_EDGE_PX } : { x: 0, y: 0 };
  }

  $effect(() => {
    const heard = spots.list;
    board.items.length;
    let current = true;
    void untrack(() => placeSpots(heard, agentWhere, (agent) => whoIs(agent, roster.defs), (seed) => lookBook.lookOf(seed).color)).then((placed) => current && (agentCursors = placed));

    return () => (current = false);
  });

  const arrivedAtMount = untrack(() => boards.arrival?.tick ?? 0);
  let cameraMoved = false;
  let fittedTo = '';
  const room = $derived(`${camera.w}x${camera.h}`);
  const frameBox = $derived(alone && !gesturing ? JSON.stringify(whole) : null);

  $effect(() => {
    const box = frameBox;
    void room;
    if (box === null) {
      return;
    }
    cameraMoved &&= box === fittedTo;
    fittedTo = box;
    untrack(() => cameraMoved || shell?.fitStart());
  });

  function fit() {
    cameraMoved = false;
    shell?.fitAll();
  }

  $effect(() => {
    const arrival = boards.arrival;
    if (!arrival || arrival.tick === arrivedAtMount) {
      return;
    }
    untrack(() => cameraMoved || isShown(boards.shown, board.id, board.items.find((one) => one.id === arrival.id)) || revealItem(arrival.id));
  });

  $effect(() => {
    boardTools.api = {
      pages,
      components,
      text: () => (cancelPlacing(), addEditing({ kind: ItemKind.Text, content: NEW_TEXT, at: landing() })),
      doc: () => (cancelPlacing(), addEditing({ kind: ItemKind.Doc, content: '# Untitled\n\n', at: landing() })),
      imageFile: (file) => (cancelPlacing(), readFile(file, landing())),
      link: (address) => (cancelPlacing(), revealIfHidden(addLink(board.id, address, landing()))),
      view: (route, device) => (cancelPlacing(), addView(route, device)),
      frame: (size) => (cancelPlacing(), addFrame(size)),
      component: (row) => (cancelPlacing(), pickComponent(row)),
      place: (pick) => {
        placing = pick;
        draft = null;
        placePreview = null;
      },
      fit,
      undo: () => undo(board.id),
      redo: () => redo(board.id)
    };

    return () => (boardTools.api = null);
  });

  let exportOpen = $state<string | null>(null);

  const selectedItems = $derived(items.filter((one) => selected.has(one.id) && (alone || !one.hidden)));
  const selectedShapes = $derived(selectedItems.filter((one) => one.kind === ItemKind.Shape));
  const selectedWires = $derived(selectedItems.filter((one) => one.kind === ItemKind.Connector));
  const commonFill = $derived.by<FillId | null>(() => {
    const fills = selectedShapes.map((one) => parseShape(one.content)?.fill);

    return fills.length > 0 && fills.every((one) => one === fills[0]) ? fills[0]! : null;
  });
  const commonRoute = $derived.by<Route | null>(() => {
    const routes = selectedWires.map((one) => parseConnector(one.content)?.route);

    return routes.length > 0 && routes.every((one) => one === routes[0]) ? routes[0]! : null;
  });
  const allStartArrow = $derived(selectedWires.length > 0 && selectedWires.every((one) => parseConnector(one.content)?.startArrow === true));
  const allEndArrow = $derived(selectedWires.length > 0 && selectedWires.every((one) => parseConnector(one.content)?.endArrow === true));
  const hasDiagramBar = $derived(selectedShapes.length > 0 || selectedWires.length > 0);

  const screenBox = $derived.by<Rect | null>(() => {
    const hullBox = hull(selectedItems.map(shape));
    const { view } = camera;

    return hullBox ? { x: view.x + hullBox.x * view.scale, y: view.y + hullBox.y * view.scale, w: hullBox.w * view.scale, h: hullBox.h * view.scale } : null;
  });

  const arrangeShown = $derived(!camera.moving && !gesturing && marquee === null && editingId === null && camera.w > 0);
  const soleTile = $derived(selectedItems.length === 1 ? (tileOf(selectedItems[0].id) ?? null) : null);

  const openable = $derived(onalone && !alone && selectedItems.length === 1 && isFrame(selectedItems[0]) ? selectedItems[0].id : null);

  const open = (item: Item) => item.kind === ItemKind.Link && !editingId && openUrl(JSON.parse(item.content).url);
</script>

<svelte:window onmessage={bridged} onpointermove={tracked} onpointerdowncapture={downCapture} oncopy={copied} onpaste={pasted} ondragover={(e) => (e.target as HTMLElement | null)?.closest?.('[data-testid=board-canvas]') && e.preventDefault()} ondrop={dropped} />

<CanvasShell
  bind:this={shell}
  frames={tiles}
  bounds={whole}
  startBounds={start}
  startView={phone || alone ? null : (resume.views[board.id] ?? null)}
  zoombar={!phone}
  insets={FIT_INSETS}
  keeps={(view, size) => (focused ? isWhole(view, size, pad(shape(focused), 0), FIT_INSETS) : showsAny(view, size, shown.map((one) => ({ x: one.x, y: one.y, width: one.w, height: one.h }))))}
  onuser={() => (cameraMoved = true)}
  onmoving={(moving, view, size) => (camera = { moving, view, w: size.w, h: size.h })}
  onview={(view, size, touched) => ((boards.hover = null), touched && !phone && !alone && size.w > 0 && size.h > 0 && rememberView(board.id, view))}
  label={`Board ${board.title}`}
  testid="board-canvas"
  frameLabel={(tile) => VIEWS[tile.item.kind].name(tile.item)}
  srcOf={(tile) => tile.target}
  minLiveWidth={alone ? 0 : FRAME_MIN_LIVE_PX}
  liveCap={FRAME_LIVE_CAP}
  maxLoading={PAGES_LOADING}
  ondrawn={(all) => (pagesDrawn ||= all)}
  rests={alone ? null : restsFrame}
  {moves}
  hitOf={(tile) => ({ enabled: true, label: `Frame ${tile.item.id}` })}
  onopen={aim}
  onpress={press}
  ondblopen={enter}
  onhover={(tile) => (boards.hover = tile?.key ?? null)}
  onstatus={frameStatus}
  holdBack={holding}
  stale={views.stale}
  onshot={(key, picture) => viewOf(key) && rememberPicture(board.id, viewOf(key)!, picture)}
  reload={views.reload}
  {generation}
  editing={views.using}
  pinned={[views.using ?? picturing].filter((key) => key !== null)}
  onclose={() => (boards.selected = [])}
  onempty={sweep}
  labelRoom={(tile) => labelRoom(tile.item, items)}
>
  {#snippet card(tile: Tile, state: CardState, reason: string)}
    {@const saved = savedOf(board.id, tile.key)}
    {@const drawn = offline(tile) && (!saved?.picture || saved.older) ? drawingOf(board.id, tile.key) : null}
    {#if drawn}
      <iframe class="saved drawn" sandbox="" srcdoc={drawn} title="" tabindex="-1" data-testid="board-frame-drawing"></iframe>
    {:else if saved?.picture && (state !== CardState.Failed || serverDown)}
      <img class="saved" src={saved.picture} alt="" draggable="false" decoding="async" data-testid="board-frame-picture" />
      {#if saved.older && drawnOf(tile) === Drawn.Picture}<span class="older" data-testid="board-frame-older">Older picture</span>{/if}
    {:else if offline(tile)}
      <span class="note" data-testid="board-frame-placeholder">{VIEWS[tile.item.kind].name(tile.item)}</span>
    {:else if state === CardState.Failed && tile.item.kind === ItemKind.Component}
      {@const note = missingNote(VIEWS[tile.item.kind].name(tile.item), reason, componentView.controls[tile.key] ?? null)}
      <span class="note missing" data-testid="board-component-missing" title={reason}><strong>{note.title}</strong>{note.detail}<br />{note.hint}</span>
    {:else if state === CardState.Failed}
      <span class="note" data-testid="board-frame-failed" title={reason}>{reason}</span>
    {:else if state === CardState.Unanswered}
      <span class="note unanswered" data-testid="board-frame-unanswered">Didn't load<button type="button" data-testid="board-frame-retry" onpointerdown={(e) => e.stopPropagation()} onclick={() => shell?.retryPicture(tile.key)}>Retry</button></span>
    {:else if sheetOf(tile.item.content)}
      <span class="sheet" data-testid="board-post-sheet" style:background={paintValue(sheetOf(tile.item.content) ?? '')}></span>
    {:else}
      <span class="note">Rendering…</span>
    {/if}
  {/snippet}
  {#snippet overlay()}
    <PrototypeNotes {tiles} {directions} />
    <AgentCursors cursors={agentCursors} clock={spots.clock} zoomed />
    {#each tiles as tile (tile.key)}
      {#if selected.has(tile.key) || boards.hover === tile.key}
        <div class="halo" class:on={selected.has(tile.key)} class:inside={boards.inside === tile.key} data-testid="board-frame-halo" style={`left:${tile.x}px;top:${tile.y}px;width:${tile.width}px;height:${tile.height}px`}></div>
      {/if}
      {#if viewOf(tile.key) && views.runs[tile.key] && (views.runs[tile.key].phase === Phase.Held || views.runs[tile.key].phase === Phase.Failed || views.runs[tile.key].phase === Phase.Outdated)}
        <div class="note-bar" data-testid="board-view-note" data-phase={views.runs[tile.key].phase} style={`left:${tile.x}px;top:${tile.y + tile.height}px;max-width:${tile.width}px`}>
          <span>{noteOf(views.runs[tile.key])}</span>
          {#if views.runs[tile.key].phase === Phase.Held}<button type="button" data-testid="board-view-run-held" onclick={() => runHeld(tile.key)}>Run it</button>{/if}
        </div>
      {/if}
      {#if hosted && tile.item.kind === ItemKind.Component && selected.has(tile.key) && boards.selected.length === 1 && !tile.item.locked && boards.inside !== tile.key}
        <ComponentHandles x={tile.x} y={tile.y} width={tile.width} height={tile.height} ongrab={(grip, e) => grab(tile.item, grip, e)} onhug={(grip) => hugGrip(tile.item, grip)} />
      {/if}
    {/each}
    {#each tiles as tile (tile.key)}
      {#if tile.item.kind === ItemKind.Component && selected.has(tile.key) && componentView.variant !== null}
        {@const cell = componentView.cells[tile.key]?.find((one) => one.index === componentView.variant)}
        {#if cell}
          <div class="pickbox variant" data-testid="board-variant-halo" style={`left:${tile.x + cell.x}px;top:${tile.y + cell.y}px;width:${cell.width}px;height:${cell.height}px`}></div>
        {/if}
      {/if}
    {/each}
    {#if boards.lit && boards.inside}
      {@const host = tileOf(boards.inside)}
      {#if host}
        {@const lit = insideTile(boards.lit.rect, host)}
        <div class="pickbox lit" data-testid="board-frame-lit" style={`left:${host.x + lit.x}px;top:${host.y + lit.y}px;width:${lit.width}px;height:${lit.height}px`}></div>
      {/if}
    {/if}
    {#if picked && boards.inside}
      {@const host = tileOf(boards.inside)}
      {#if host}
        {@const pickedBox = insideTile(picked.rect, host)}
        <div class="pickbox" data-testid="board-frame-pick" style={`left:${host.x + pickedBox.x}px;top:${host.y + pickedBox.y}px;width:${pickedBox.width}px;height:${pickedBox.height}px`}></div>
      {/if}
    {/if}
  {/snippet}
  {#snippet titleRow(tile: Tile)}
    {#if renamingTile === tile.key}
      <!-- svelte-ignore a11y_autofocus -->
      <input class="label-rename" value={VIEWS[tile.item.kind].name(tile.item)} aria-label="Frame name" data-testid="label-rename" autofocus onpointerdown={(e) => e.stopPropagation()} onblur={(e) => finishRename(e, tile)} onkeydown={(e) => (e.key === 'Enter' && e.currentTarget.blur()) || (e.key === 'Escape' && ((renamingTile = null), e.stopPropagation()))} />
    {:else}
      <span class="label-text" data-testid="label-name" role="presentation" ondblclick={(e) => (e.stopPropagation(), (renamingTile = tile.key))}>{VIEWS[tile.item.kind].name(tile.item)}</span>
    {/if}
  {/snippet}
  {#snippet world()}
    <div class="plane" bind:this={plane}>
      {#each drawn as item (item.id)}
        {@const kind = VIEWS[item.kind]}
        {@const Body = kind.view}
        <div
          class="item"
          class:on={selected.has(item.id)}
          class:lit={boards.hover === item.id}
          class:editing={editingId === item.id}
          class:gone={item.hidden && !alone}
          class:wire={item.kind === ItemKind.Connector}
          class:section={isSectionItem(item)}
          role="button"
          tabindex="-1"
          aria-label={`${item.kind} ${item.id}`}
          data-testid="board-item"
          data-item={item.id}
          data-kind={item.kind}
          style={`left:${shape(item).x}px;top:${shape(item).y}px;width:${shape(item).w}px;height:${shape(item).h}px`}
          onpointerdown={(e) => grab(item, Grip.Move, e)}
          onclick={() => tapped(item)}
          onpointerenter={() => (boards.hover = item.id)}
          onpointerleave={() => (boards.hover = null)}
          ondblclick={(e) => (e.metaKey || e.ctrlKey ? open(item) : edit(item))}
        >
          {#if sealed.includes(item.id)}
            <span class="note" data-testid="board-too-large">Too large to show here</span>
          {:else}
            <Body {item} editing={editingId === item.id} onwrite={(value) => kind.save(board.id, item.id, value)} onleave={() => (editingId = null)} />
          {/if}
          {#if selected.has(item.id) && boards.selected.length === 1 && editingId === null && item.kind !== ItemKind.Frame && item.kind !== ItemKind.Component && item.kind !== ItemKind.Connector}
            {#each phone ? gripsFor(item.w * camera.view.scale) : GRIPS as grip (grip)}
              <span class="grip" role="slider" aria-label={`Resize ${grip}`} aria-valuenow={item.w} tabindex="-1" data-grip={grip} style={`left:${GRIP_AT[grip][0]}%;top:${GRIP_AT[grip][1]}%;cursor:${grip}-resize`} onpointerdown={(e) => grab(item, grip, e)}></span>
            {/each}
          {/if}
          {#if item.kind !== ItemKind.Connector && editingId === null && !sealed.includes(item.id) && !item.locked && !alone && (boards.hover === item.id || selected.has(item.id))}
            {#each WIRE_SIDES as side (side)}
              <span class={`wire-handle ${side}`} role="button" aria-label={`Connect from ${side}`} data-side={side} data-testid="connector-handle" onpointerdown={(e) => startWire(item, side, e)}></span>
            {/each}
          {/if}
        </div>
      {/each}
      {#each wires as wire (wire.item.id)}
        {@const frame = frameOf(wire.path.box)}
        <svg class="wire-layer" class:on={selected.has(wire.item.id)} style={`left:${frame.x}px;top:${frame.y}px;width:${frame.w}px;height:${frame.h}px`} viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}>
          <path class="wire-hit" d={wire.path.d} fill="none" stroke="transparent" stroke-width={WIRE_HIT_PX / Math.max(0.01, camera.view.scale)} pointer-events="stroke" onpointerdown={(e) => wired(wire.item, e)} ondblclick={(e) => (e.stopPropagation(), edit(wire.item))} />
          {#if selected.has(wire.item.id)}
            <circle class="end-handle" fill="var(--ui-panel)" stroke="var(--ui-accent)" stroke-width="2" vector-effect="non-scaling-stroke" cx={wire.fromAt.x} cy={wire.fromAt.y} r={WIRE_HANDLE_PX / Math.max(0.01, camera.view.scale)} pointer-events="all" data-testid="connector-end-start" onpointerdown={(e) => startEndDrag(wire.item, 'from', e)} />
            <circle class="end-handle" fill="var(--ui-panel)" stroke="var(--ui-accent)" stroke-width="2" vector-effect="non-scaling-stroke" cx={wire.toAt.x} cy={wire.toAt.y} r={WIRE_HANDLE_PX / Math.max(0.01, camera.view.scale)} pointer-events="all" data-testid="connector-end-end" onpointerdown={(e) => startEndDrag(wire.item, 'to', e)} />
          {/if}
        </svg>
      {/each}
      {#if draft}
        {@const draftPath = connectorPath(draft, boxes)}
        {@const frame = frameOf(draftPath.box)}
        <svg class="wire-layer draft" style={`left:${frame.x}px;top:${frame.y}px;width:${frame.w}px;height:${frame.h}px`} viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}>
          <path d={draftPath.d} fill="none" stroke="var(--ui-accent)" stroke-width="2" pointer-events="none" />
        </svg>
      {/if}
      {#if placePreview}<div class="place-preview" data-testid="board-shape-preview" style={`left:${placePreview.x}px;top:${placePreview.y}px;width:${placePreview.w}px;height:${placePreview.h}px`}></div>{/if}
      {#if marquee}<div class="marquee" data-testid="board-marquee" style={`left:${marquee.x}px;top:${marquee.y}px;width:${marquee.w}px;height:${marquee.h}px`}></div>{/if}
    </div>
  {/snippet}
  {#snippet hud()}
    {#if people && !camera.moving}{@render people(camera.view)}{/if}
    {#if prototype && !alone}
      <PrototypeBar {prototype} {directions} picked={boards.selected.length === 1 ? boards.selected[0] : null} stale={review.stale} refused={review.refused} onpick={(id) => ((boards.selected = [id]), revealItem(id))} onbring={review.onbring} onundo={review.onundo} onload={review.onload} onopen={review.onopen} onask={review.onask} />
    {/if}
    {#if board.items.length === 0 && hosted && !pagesShown()}
      <BoardStart onpick={addFrame} />
    {:else if board.items.length === 0}
      <div class="empty" data-testid="board-empty"><ClipboardList size={20} strokeWidth={1.5} /><b>{board.title}</b><span>Start with a note: add text from the bar below.</span><span>{hosted ? 'Paste an image or a link, or add a page of your app.' : 'You can also paste an image or a link.'}</span></div>
    {/if}
    {#if !phone && screenBox && selectedItems.length > 0 && (soleTile || !alone)}
      {#snippet soleActions()}
        {#if hosted && soleTile}{@render itemActions(soleTile)}{/if}
        {#if openable}<button type="button" data-testid="board-open-alone" onclick={() => onalone?.(openable)}><PanelTop size={15} />Open in a tab</button>{/if}
      {/snippet}
      {#snippet diagramActions()}
        {#if selectedShapes.length > 0}
          <span class="sep" aria-hidden="true"></span>
          {#each Object.values(FillId) as fill (fill)}
            <button type="button" class="swatch tip" class:on={commonFill === fill} aria-label={`Fill ${FILLS[fill].label}`} data-tip={FILLS[fill].label} data-testid={`board-fill-${fill}`} onclick={() => setFill(fill)}><i class="dot" style:background={FILLS[fill].fill === 'none' ? 'transparent' : FILLS[fill].fill} style:border-color={FILLS[fill].stroke}></i></button>
          {/each}
        {/if}
        {#if selectedWires.length > 0}
          <span class="sep" aria-hidden="true"></span>
          <button type="button" class="tip" class:on={commonRoute === Route.Elbow} aria-label="Elbow connector" data-tip="Elbow" data-testid="board-route-elbow" onclick={() => setRoute(Route.Elbow)}><CornerDownRight size={15} /></button>
          <button type="button" class="tip" class:on={commonRoute === Route.Straight} aria-label="Straight connector" data-tip="Straight" data-testid="board-route-straight" onclick={() => setRoute(Route.Straight)}><MinusIcon size={15} /></button>
          <button type="button" class="tip" class:on={allStartArrow} aria-label="Arrow at start" data-tip="Arrow at start" data-testid="board-arrow-start" onclick={() => setArrow('start', !allStartArrow)}><ArrowLeft size={15} /></button>
          <button type="button" class="tip" class:on={allEndArrow} aria-label="Arrow at end" data-tip="Arrow at end" data-testid="board-arrow-end" onclick={() => setArrow('end', !allEndArrow)}><ArrowRight size={15} /></button>
        {/if}
        {#if (hosted && soleTile) || openable}
          {#if hasDiagramBar}<span class="sep" aria-hidden="true"></span>{/if}
          {@render soleActions()}
        {/if}
      {/snippet}
      <BoardArrange count={selectedItems.length} box={screenBox} canvas={{ w: camera.w, h: camera.h }} named={selectedItems.some((one) => NAMED_KINDS.has(one.kind))} shown={arrangeShown} onalign={alignTo} ondistribute={spreadOut} onstack={alone ? undefined : stack} actions={hasDiagramBar || (hosted && soleTile) || openable ? diagramActions : undefined} />
    {/if}
  {/snippet}
</CanvasShell>

{#snippet itemActions(tile: Tile)}
  {@const item = viewOf(tile.key)}
  <span class="actions" data-testid="board-item-bar">
        {#if item}
  {#if views.using === tile.key}
    <button type="button" class="on" data-testid="board-view-done" onclick={() => stopUsing(tile.key)}>Done</button>
    <button type="button" data-testid="board-view-save" onclick={() => saveState(board.id, item)}>Save this state</button>
  {:else}
    <button type="button" data-testid="board-view-use" disabled={views.runs[tile.key]?.phase !== Phase.Ready} onclick={() => startUsing(item)}>Use the app</button>
  {/if}
  <button type="button" data-testid="board-view-reset" onclick={() => reset(tile.key)}>Reset</button>
  <span class="sep" aria-hidden="true"></span>
{/if}
<button type="button" aria-expanded={exportOpen === tile.key} disabled={boards.exporting !== null} data-testid="board-export" onclick={() => (exportOpen = exportOpen === tile.key ? null : tile.key)}><Download size={14} />{boards.exporting === tile.key ? 'Exporting…' : 'Export'}</button>
{#if exportOpen === tile.key}
  <button type="button" title="Export PNG at 1x" aria-label="Export PNG at 1x" disabled={boards.exporting !== null} data-testid="board-export-1" onclick={async () => (await onexport(tile.key, 1), (exportOpen = null))}>1x</button>
  <button type="button" title="Export PNG at 2x" aria-label="Export PNG at 2x" disabled={boards.exporting !== null} data-testid="board-export-2" onclick={async () => (await onexport(tile.key, 2), (exportOpen = null))}>2x</button>
{/if}
  </span>
{/snippet}

<style>
  .sheet {
    position: absolute;
    inset: 0;
    min-width: 100%;
    animation: land 0.45s cubic-bezier(0.16, 1, 0.3, 1);
  }

  @keyframes land {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet {
      animation: none;
    }
  }

  :global(.card:has(.saved)) {
    outline: none;
    animation: none;
  }

  :global(.card[data-state]:has(.drawn):not([data-covered='true'])) {
    background: none;
  }

  .saved {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    object-fit: cover;
    object-position: top left;
    border-radius: inherit;
  }

  .drawn {
    border: 0;
    pointer-events: none;
  }

  .older {
    position: absolute;
    right: calc(6px / var(--zoom, 1));
    bottom: calc(6px / var(--zoom, 1));
    padding: calc(2px / var(--zoom, 1)) calc(6px / var(--zoom, 1));
    border-radius: calc(4px / var(--zoom, 1));
    background: var(--ui-bg, #0f0f0f);
    color: var(--ui-text-2, #8f8f8f);
    font-size: calc(11px / var(--zoom, 1));
  }

  .label-rename {
    font: inherit;
    color: inherit;
    background: var(--ui-bg, #0f0f0f);
    border: 1px solid var(--ui-border, #2c2c2c);
    border-radius: 4px;
    padding: 0 4px;
    min-width: 120px;
  }

  .plane {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
  }

  .item {
    position: absolute;
    cursor: default;
    outline-offset: 0;
    user-select: none;
  }

  .item.gone {
    display: none;
  }

  .item.wire,
  .item.section {
    pointer-events: none;
  }

  .item.wire.on {
    outline: none;
  }

  .item.section .grip,
  .item.section .wire-handle {
    pointer-events: auto;
  }

  .wire-handle {
    position: absolute;
    z-index: 2;
    box-sizing: border-box;
    width: calc(9px / var(--zoom));
    height: calc(9px / var(--zoom));
    border: calc(1.5px / var(--zoom)) solid var(--ui-accent);
    border-radius: 50%;
    background: #fff;
    cursor: crosshair;
    transform: translate(-50%, -50%);
  }

  .wire-handle.n {
    left: 50%;
    top: 0;
    transform: translate(-50%, -50%) translateY(calc(-10px / var(--zoom)));
  }

  .wire-handle.s {
    left: 50%;
    top: 100%;
    transform: translate(-50%, -50%) translateY(calc(10px / var(--zoom)));
  }

  .wire-handle.e {
    left: 100%;
    top: 50%;
    transform: translate(-50%, -50%) translateX(calc(10px / var(--zoom)));
  }

  .wire-handle.w {
    left: 0;
    top: 50%;
    transform: translate(-50%, -50%) translateX(calc(-10px / var(--zoom)));
  }

  .wire-layer {
    position: absolute;
    overflow: visible;
    pointer-events: none;
  }

  .wire-hit {
    pointer-events: stroke;
    cursor: pointer;
  }

  .end-handle {
    pointer-events: all;
    cursor: crosshair;
  }

  .place-preview {
    position: absolute;
    box-sizing: border-box;
    border: calc(1.5px / var(--zoom)) dashed var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 10%, transparent);
    pointer-events: none;
  }

  :global(.arrange .swatch) {
    padding: 0;
  }

  :global(.arrange .dot) {
    display: block;
    box-sizing: border-box;
    width: 14px;
    height: 14px;
    border: 1.5px solid;
    border-radius: 50%;
  }

  .item.editing {
    user-select: text;
  }

  .item.lit {
    outline: calc(1px / var(--zoom)) solid var(--ui-accent);
  }

  .item.on {
    outline: calc(2px / var(--zoom)) solid var(--ui-accent);
  }

  .grip {
    position: absolute;
    width: calc(10px / var(--zoom));
    height: calc(10px / var(--zoom));
    border: calc(1.5px / var(--zoom)) solid var(--ui-accent);
    border-radius: calc(2px / var(--zoom));
    background: #fff;
    transform: translate(-50%, -50%);
  }

  .halo {
    position: absolute;
    outline: calc(1px / var(--zoom)) solid var(--ui-accent);
    outline-offset: 0;
    pointer-events: none;
  }

  .halo.on {
    outline-width: calc(2px / var(--zoom));
  }

  .halo.inside {
    outline-style: dashed;
  }

  .pickbox {
    position: absolute;
    outline: calc(2px / var(--zoom)) solid var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 10%, transparent);
    pointer-events: none;
  }

  .pickbox.variant {
    outline-style: dashed;
    background: none;
  }

  .pickbox.lit {
    outline-width: calc(1px / var(--zoom));
    background: none;
  }

  .label-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .note {
    color: var(--ui-text-2);
    font-size: calc(var(--ui-text-sm) / var(--zoom));
  }

  .unanswered {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(8px / var(--zoom));
  }

  .missing {
    display: block;
    padding: calc(12px / var(--zoom));
    line-height: 1.5;
  }

  .missing strong {
    display: block;
    color: var(--ui-text);
  }

  .unanswered button,
  .note-bar button {
    white-space: nowrap;
    height: calc(26px / var(--zoom));
    padding: 0 calc(8px / var(--zoom));
    border: 0;
    border-radius: calc(6px / var(--zoom));
    background: var(--ui-panel);
    box-shadow: 0 0 0 calc(1px / var(--zoom)) color-mix(in srgb, var(--ui-text) 12%, transparent);
    color: var(--ui-text);
    font-size: calc(var(--ui-text-sm) / var(--zoom));
    cursor: pointer;
  }

  .note-bar {
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    width: max-content;
    gap: calc(6px / var(--zoom));
    margin-top: calc(8px / var(--zoom));
    padding: calc(6px / var(--zoom)) calc(8px / var(--zoom));
    border-radius: calc(6px / var(--zoom));
    background: var(--ui-panel);
    box-shadow: 0 0 0 calc(1px / var(--zoom)) var(--ui-accent);
    color: var(--ui-text);
    font-size: calc(var(--ui-text-sm) / var(--zoom));
    pointer-events: auto;
  }

  .marquee {
    position: absolute;
    border: calc(1px / var(--zoom)) solid var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    pointer-events: none;
  }

  .empty {
    position: absolute;
    top: 50%;
    left: 50%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    pointer-events: none;
    transform: translate(-50%, -50%);
  }

  .empty.dim {
    opacity: 0;
  }

  .empty b {
    color: var(--ui-text);
    font-weight: 600;
  }



  .actions {
    display: flex;
    align-items: center;
    gap: 2px;
  }
</style>
