<script lang="ts">
  import AlignCenterHorizontal from '@lucide/svelte/icons/align-center-horizontal';
  import AlignCenterVertical from '@lucide/svelte/icons/align-center-vertical';
  import AlignEndHorizontal from '@lucide/svelte/icons/align-end-horizontal';
  import AlignEndVertical from '@lucide/svelte/icons/align-end-vertical';
  import AlignHorizontalDistributeCenter from '@lucide/svelte/icons/align-horizontal-distribute-center';
  import AlignStartHorizontal from '@lucide/svelte/icons/align-start-horizontal';
  import AlignStartVertical from '@lucide/svelte/icons/align-start-vertical';
  import AlignVerticalDistributeCenter from '@lucide/svelte/icons/align-vertical-distribute-center';
  import AppWindow from '@lucide/svelte/icons/app-window';
  import BringToFront from '@lucide/svelte/icons/bring-to-front';
  import SendToBack from '@lucide/svelte/icons/send-to-back';
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import Download from '@lucide/svelte/icons/download';
  import FileText from '@lucide/svelte/icons/file-text';
  import ImageIcon from '@lucide/svelte/icons/image';
  import LayoutTemplate from '@lucide/svelte/icons/layout-template';
  import ComponentIcon from '@lucide/svelte/icons/component';
  import LinkIcon from '@lucide/svelte/icons/link';
  import Maximize from '@lucide/svelte/icons/maximize';
  import TypeIcon from '@lucide/svelte/icons/type';
  import { untrack } from 'svelte';
  import { BRIDGE_READY } from '../messages';
  import { Size } from './sizes';
  import { Phase, appIsDown, appNote, boxOfDevice, holdsPicture, noteOf } from './board-view';
  import { loadViewTrees, ownContent, rememberPicture, rememberedPicture, remembered, painted, refreshViewTrees, rereadWaiting, retryTree, woke, reset, returned, runHeld, saveState, startUsing, stopUsing, views } from './board-view.svelte';
  import { FRAME_PRESETS, customSize, type FrameSize } from '../../../packages/boards/src/frame';
  import { sourceOf } from '../../../packages/boards/src/frame-flavor';
  import { extOfImage } from '../../../packages/boards/src/kinds';
  import { toHost } from './host';
  import { ServerAction, ServerState, ToHost } from '../messages';
  import { ACTION_LABEL } from './server-look';
  import { ItemKind, hull, type Box, type Board, type Item } from '../../../packages/boards/src/model';
  import type { Pick } from '../messages';
  import CanvasShell from './CanvasShell.svelte';
  import { CardState, type MountStatus } from './canvas-card';
  import { restsNow } from './frame-rest';
  import { insideTile, tilesOf, type Tile } from './board-frame';
  import { labelRoom } from './board-label';
  import type { Bounds } from './canvas-layout';
  import { GRIPS, Grip, dragged, draggedKeeping, type Resize } from './board-drag';
  import { naturalOf, visibleBox } from './board-picture';
  import { firstSize } from '../../../packages/boards/src/picture';
  import { resizedBox } from './board-area';
  import { GRIP_AT } from './board-grips';
  import { beginResize, endResize, heardSize, hugArea } from './board-area.svelte';
  import { sidesOf } from './board-area';
  import ComponentHandles from './ComponentHandles.svelte';
  import { inside, rectOf } from './board-edit';
  import { Align, Axis, Layer, align, distribute, isNudgeKey, layered, nudged } from './board-arrange';
  import { VIEWS } from './board-kinds';
  import { KeyAction, KeyFrom, canvasTakes, keyActionOf, pastedItem } from './board-keys';
  import { NEW_TEXT } from './board-focus';
  import { Reveal, naturals, addAppView, addItem, type Fresh, addLink, boards, checkpoint, duplicate, flaggedIds, openUrl, place, redo, rememberView, removeItems, renameItem, reorder, resume, revealItem, shelve, undo, unshelve } from './boards-state.svelte';
  import { isTyping, isWhole, showsAny } from './canvas-view';
  import { SHELF_MARK } from './board-shelf';
  import type { ComponentRow } from '../host/component-list';
  import { addComponent, chooseAt, componentView, heardComponent } from './board-component.svelte';
  import { missingNote } from './board-component';
  import ComponentPicker from './ComponentPicker.svelte';
  import { draggedComponent } from './component-picker';

  type PageChoice = { route: string; label: string };

  type Props = { pages: PageChoice[]; changed: { files: string[] } | null; board: Board; focus: string | null; base: string | null; picked: Pick | null; onpick: (at: { x: number; y: number } | null) => void; onlit: (at: { x: number; y: number } | null) => void; onexport: (id: string, scale: number) => void; onedit: (at: { x: number; y: number }) => void; components: ComponentRow[]; app: ServerState };

  let { pages, changed, board, focus, base, picked, onpick, onlit, onexport, onedit, components, app }: Props = $props();

  const PRIMARY_BUTTON = 0;
  const APP_BACK_STEADY_MS = 2500;
  const FRAME_GAP = 120;
  const FOCUS_PAD = 220;
  const BAR_ROOM_PX = 120;
  const FIT_PAD = 80;
  const FIT_INSETS = { top: 120, right: 48, bottom: 100, left: 48 };
  const EMPTY_WORLD: Bounds = { x: 0, y: 0, width: 1200, height: 700 };
  const MOVE_THRESHOLD_PX = 3;

  const revealedAtMount = untrack(() => boards.reveal?.tick ?? 0);
  let shell = $state<{ focusOn: (target: Bounds) => void; revealOn: (target: Bounds) => void; fitAll: () => void; pictured: (key: string) => boolean; topOf: (worldY: number) => number; seed: (key: string, picture: string) => void } | null>(null);
  let plane = $state<HTMLDivElement | null>(null);
  let canvasEl = $state<HTMLElement | null>(null);
  let editingId = $state<string | null>(null);
  let marquee = $state<Box | null>(null);
  let adding = $state<'link' | 'frame' | 'view' | 'component' | null>(null);
  let viewRoute = $state('/');
  let viewDevice = $state<Size>(Size.Phone);
  let pointer: { x: number; y: number } | null = null;
  let picker = $state<HTMLInputElement | null>(null);

  $effect(() => {
    canvasEl = plane?.closest<HTMLElement>('[data-scale]') ?? null;
  });

  const selected = $derived(new Set(boards.selected));
  const restsFrame = (key: string) => restsNow(key, { active: selected.has(key) || views.using === key || boards.inside === key ? key : null, hovered: boards.hover, waking: views.runs[key]?.phase === Phase.Replaying, playing: false, moving: false });
  const tiles = $derived(tilesOf(board.items, board.id, base, flaggedIds(board, 'hidden')));
  const tileOf = (key: string): Tile | undefined => tiles.find((one) => one.key === key);
  const SIZE_EPSILON = 0.5;
  const FRAME_LIVE_CAP = 6;
  const FRAME_MIN_LIVE_PX = 240;
  const shape = (item: Item): Box => visibleBox(item, naturals[item.id] ?? null);
  const shown = $derived(board.items.filter((one) => !one.hidden).map(shape));
  const spread = $derived(hull(shown));
  const pad = (box: Box, by: number): Bounds => ({ x: box.x - by, y: box.y - by, width: box.w + 2 * by, height: box.h + 2 * by });
  const whole = $derived<Bounds>(spread ? pad(spread, FIT_PAD) : EMPTY_WORLD);
  const start = $derived.by<Bounds>(() => {
    const one = board.items.find((it) => it.id === untrack(() => focus));

    return one ? pad(shape(one), FOCUS_PAD) : whole;
  });

  const focused = $derived(board.items.find((one) => one.id === untrack(() => focus)) ?? null);

  const scaleOf = (): number => Number(canvasEl?.dataset.scale ?? 1);

  function worldOf(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const origin = plane!.getBoundingClientRect();
    const scale = scaleOf();

    return { x: (e.clientX - origin.left) / scale, y: (e.clientY - origin.top) / scale };
  }

  function centre(): { x: number; y: number } {
    const box = canvasEl!.getBoundingClientRect();

    return worldOf({ clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 });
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

  function grab(item: Item, grip: Grip, e: PointerEvent) {
    if (e.button !== PRIMARY_BUTTON || editingId === item.id) {
      return;
    }
    if (item.locked) {
      e.stopPropagation();
      choose(item.id, e.shiftKey);

      return;
    }
    e.stopPropagation();
    choose(item.id, e.shiftKey && grip === Grip.Move);
    const moving = board.items.filter((one) => selected.has(one.id) || one.id === item.id);
    const from = { x: e.clientX, y: e.clientY, scale: scaleOf(), boxes: moving.map((one) => ({ id: one.id, ...shape(one) })) };
    const target = e.currentTarget as HTMLElement;
    const resizes = item.kind === ItemKind.Component && grip !== Grip.Move ? grip : null;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - from.x) / from.scale;
      const dy = (ev.clientY - from.y) / from.scale;
      if (!moved && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < MOVE_THRESHOLD_PX) {
        return;
      }
      if (!moved) {
        checkpoint(board.id);
        moved = true;
        resizes && beginResize(item, resizes);
      }
      from.boxes.forEach((box) => Object.assign(board.items.find((one) => one.id === box.id) ?? {}, grip === Grip.Move ? { x: box.x + dx, y: box.y + dy } : (resizes ? resizedBox(box, grip, dx, dy, ev.shiftKey) : resizer(box.id)(box, grip, dx, dy))));
    };
    const end = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', end);
      target.removeEventListener('pointercancel', end);
      moved && place(board.id, moving.map((one) => ({ id: one.id, ...shape(one) })).map(({ id, x, y, w, h }) => ({ id, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) })), false);
      moved && resizes && endResize(board.id, item, resizes);
    };
    target.setPointerCapture(e.pointerId);
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  }

  const resizer = (id: string) => (board.items.find((one) => one.id === id)?.kind === ItemKind.Image ? draggedKeeping : dragged);

  function sweep(e: PointerEvent) {
    if ((e.target as Element).classList.contains('hit')) {
      return;
    }
    const base = e.shiftKey ? boards.selected : [];
    const from = worldOf(e);
    const origin = { x: e.clientX, y: e.clientY };
    let moved = false;
    editingId = null;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) < MOVE_THRESHOLD_PX) {
        return;
      }
      moved = true;
      marquee = rectOf(from, worldOf(ev));
      boards.selected = [...new Set([...base, ...inside(board.items.map((one) => ({ id: one.id, ...shape(one) })), marquee)])];
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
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
    adding = null;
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
    adding = null;
  }

  function submitCustom(e: SubmitEvent) {
    e.preventDefault();
    const form = new FormData(e.currentTarget as HTMLFormElement);
    const size = customSize(String(form.get('w') ?? ''), String(form.get('h') ?? ''));
    size && addFrame(size);
  }

  let renamingTile = $state<string | null>(null);

  function finishRename(e: Event, tile: Tile) {
    renamingTile === null || renameItem(board.id, tile.key, (e.currentTarget as HTMLInputElement).value);
    renamingTile = null;
  }


  function addView() {
    const { w, h } = boxOfDevice(viewDevice);
    void addAppView(board.id, { route: viewRoute, device: viewDevice, size: { w, h }, at: landing() }).then((placed) => revealIfHidden(placed?.item ?? null));
    adding = null;
  }

  const DEVICE_CHOICES = [Size.Desktop, Size.Tablet, Size.Phone];

  const viewOf = (key: string): Item | undefined => board.items.find((one) => one.id === key && one.kind === ItemKind.View);

  const serverDown = $derived(appIsDown(app));

  const holding = (tile: Tile): boolean => holdsPicture({ run: views.runs[tile.key], pictured: shell?.pictured(tile.key) === true, down: serverDown });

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
    untrack(() => void loadViewTrees(board, base));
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

  const edit = (item: Item) => VIEWS[item.kind].editable && ((boards.selected = [item.id]), (editingId = item.id));

  function addEditing(fresh: Fresh) {
    const id = addItem(board.id, fresh);
    const made = board.items.find((item) => item.id === id);
    made && edit(made);
    revealIfHidden(id);
  }

  function readFile(file: File, at: { x: number; y: number }) {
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
    if (!(e.target as HTMLElement | null)?.closest?.('[data-testid=board-canvas]')) {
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

  function tracked(e: PointerEvent) {
    const over = e.target as HTMLElement | null;
    pointer = over?.closest?.('[data-testid=board-canvas]') && !over.closest('[data-testid=board-adder]') ? worldOf(e) : null;
    boards.inside && lit(tileOf(boards.inside));
  }

  function copied(e: ClipboardEvent) {
    if (isTyping(e.target as HTMLElement | null) || !shelve(board.id, boards.selected)) {
      return;
    }
    e.preventDefault();
    e.clipboardData?.setData('text/plain', SHELF_MARK);
  }

  function pasted(e: ClipboardEvent) {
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

  const KEY_RUN: Record<KeyAction, () => void> = {
    [KeyAction.Delete]: () => removeItems(board.id, boards.selected),
    [KeyAction.Duplicate]: () => duplicate(board.id, boards.selected),
    [KeyAction.Undo]: () => undo(board.id),
    [KeyAction.Redo]: () => redo(board.id),
    [KeyAction.All]: () => (boards.selected = board.items.map((one) => one.id)),
    [KeyAction.Clear]: () => (boards.inside ? leave() : (boards.selected = [])),
    [KeyAction.Front]: () => stack(Layer.Front),
    [KeyAction.Back]: () => stack(Layer.Back)
  };

  const NEEDS_SELECTION = new Set([KeyAction.Delete, KeyAction.Duplicate, KeyAction.Clear, KeyAction.Front, KeyAction.Back]);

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
    if (isNudgeKey(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey && boards.selected.length > 0 && boards.inside === null) {
      nudge(e);
      return;
    }
    const action = keyActionOf(e);
    const from = (e.target as HTMLElement | null)?.closest?.('[role=tree]') ? KeyFrom.Tree : KeyFrom.Canvas;
    if (!action || (NEEDS_SELECTION.has(action) && boards.selected.length === 0) || !canvasTakes(action, { from, inside: boards.inside !== null })) {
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
    const one = target && untrack(() => board.items.find((it) => it.id === target.id));
    const box = target?.rect ?? one;
    const canvas = shell;
    box && canvas && untrack(() => (target?.mode === Reveal.Fit ? canvas.focusOn(pad(box, 0)) : canvas.revealOn(pad(box, 0))));
  });

  const arrivedAtMount = untrack(() => boards.arrival?.tick ?? 0);
  let cameraMoved = false;

  $effect(() => {
    const arrival = boards.arrival;
    if (!arrival || arrival.tick === arrivedAtMount) {
      return;
    }
    untrack(() => cameraMoved || revealItem(arrival.id));
  });

  function pick(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    file && readFile(file, landing());
    (e.currentTarget as HTMLInputElement).value = '';
  }

  function submitLink(e: SubmitEvent) {
    e.preventDefault();
    const field = (e.currentTarget as HTMLFormElement).elements.namedItem('url') as HTMLInputElement;
    const url = /^https?:\/\//i.test(field.value.trim()) ? field.value.trim() : `https://${field.value.trim()}`;
    field.value.trim() && revealIfHidden(addLink(board.id, url, landing()));
    adding = null;
  }

  let exportOpen = $state<string | null>(null);

  function noRoomAbove(tile: Tile): boolean {
    const scale = shell ? shell.topOf(1) - shell.topOf(0) : 1;
    const reach = BAR_ROOM_PX / scale;
    const crowded = board.items.some((one) => one.id !== tile.key && one.x < tile.x + tile.width && one.x + one.w > tile.x && one.y < tile.y && one.y + one.h > tile.y - reach);

    return crowded || (shell?.topOf(tile.y) ?? Infinity) < BAR_ROOM_PX;
  }

  const open = (item: Item) => item.kind === ItemKind.Link && !editingId && openUrl(JSON.parse(item.content).url);
</script>

<svelte:window onmessage={bridged} onpointermove={tracked} oncopy={copied} onpaste={pasted} ondragover={(e) => (e.target as HTMLElement | null)?.closest?.('[data-testid=board-canvas]') && e.preventDefault()} ondrop={dropped} />

<CanvasShell
  bind:this={shell}
  frames={tiles}
  bounds={whole}
  startBounds={start}
  startView={resume.views[board.id] ?? null}
  insets={FIT_INSETS}
  keeps={(view, size) => (focused ? isWhole(view, size, pad(shape(focused), 0), FIT_INSETS) : showsAny(view, size, shown.map((one) => ({ x: one.x, y: one.y, width: one.w, height: one.h }))))}
  onuser={() => (cameraMoved = true)}
  onview={(view, size, touched) => ((boards.hover = null), touched && size.w > 0 && size.h > 0 && rememberView(board.id, view))}
  label={`Board ${board.title}`}
  testid="board-canvas"
  frameLabel={(tile) => VIEWS[tile.item.kind].name(tile.item)}
  srcOf={(tile) => tile.target}
  minLiveWidth={FRAME_MIN_LIVE_PX}
  liveCap={FRAME_LIVE_CAP}
  rests={restsFrame}
  hitOf={(tile) => ({ enabled: true, title: '', label: `Frame ${tile.item.id}` })}
  onopen={aim}
  onpress={press}
  ondblopen={enter}
  onhover={(tile) => (boards.hover = tile?.key ?? null)}
  onstatus={frameStatus}
  holdBack={holding}
  stale={views.stale}
  onshot={(key, picture) => viewOf(key) && rememberPicture(board.id, viewOf(key)!, picture)}
  reload={views.reload}
  editing={views.using}
  pinned={views.using ? [views.using] : []}
  onclose={() => (boards.selected = [])}
  onempty={sweep}
  labelRoom={(tile) => labelRoom(tile.item, board.items)}
>
  {#snippet card(tile: Tile, state: CardState, reason: string)}
    {#if tile.target === null}
      <span class="note" data-testid="board-frame-offline">Start the app to see this frame</span>
    {:else if state === CardState.Failed && tile.item.kind === ItemKind.Component}
      {@const note = missingNote(VIEWS[tile.item.kind].name(tile.item), reason, componentView.controls[tile.key] ?? null)}
      <span class="note missing" data-testid="board-component-missing" title={reason}><strong>{note.title}</strong>{note.detail}<br />{note.hint}</span>
    {:else if state === CardState.Failed}
      <span class="note" data-testid="board-frame-failed" title={reason}>{reason}</span>
    {:else}
      <span class="note">Rendering…</span>
    {/if}
  {/snippet}
  {#snippet overlay()}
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
      {#if tile.item.kind === ItemKind.Component && selected.has(tile.key) && boards.selected.length === 1 && !tile.item.locked && boards.inside !== tile.key}
        <ComponentHandles x={tile.x} y={tile.y} width={tile.width} height={tile.height} ongrab={(grip, e) => grab(tile.item, grip, e)} onhug={(grip) => hugGrip(tile.item, grip)} />
      {/if}
      {#if selected.has(tile.key) && boards.selected.length === 1}
        {@const item = viewOf(tile.key)}
        {@const below = noRoomAbove(tile)}
        <div class="itembar" class:below data-testid="board-item-bar" role="toolbar" aria-label="Actions" style={`left:${tile.x}px;top:${below ? tile.y + tile.height : tile.y}px`}>
          {#if item}
            {#if views.using === tile.key}
              <button type="button" class="on" data-testid="board-view-done" onclick={() => stopUsing(tile.key)}>Done</button>
              <button type="button" data-testid="board-view-save" onclick={() => saveState(board.id, item)}>Save this state</button>
            {:else}
              <button type="button" data-testid="board-view-use" disabled={views.runs[tile.key]?.phase !== Phase.Ready} onclick={() => startUsing(item)}>Use the app</button>
            {/if}
            <button type="button" data-testid="board-view-reset" onclick={() => reset(tile.key)}>Reset</button>
            <span class="rule"></span>
          {/if}
          <button type="button" aria-expanded={exportOpen === tile.key} data-testid="board-export" onclick={() => (exportOpen = exportOpen === tile.key ? null : tile.key)}><Download size={14} />Export</button>
          {#if exportOpen === tile.key}
            <button type="button" title="Export PNG at 1x" aria-label="Export PNG at 1x" data-testid="board-export-1" onclick={() => ((exportOpen = null), onexport(tile.key, 1))}>1x</button>
            <button type="button" title="Export PNG at 2x" aria-label="Export PNG at 2x" data-testid="board-export-2" onclick={() => ((exportOpen = null), onexport(tile.key, 2))}>2x</button>
          {/if}
        </div>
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
      {#each board.items as item (item.id)}
        {@const kind = VIEWS[item.kind]}
        {@const Body = kind.view}
        <div
          class="item"
          class:on={selected.has(item.id)}
          class:lit={boards.hover === item.id}
          class:editing={editingId === item.id}
          class:gone={item.hidden}
          role="button"
          tabindex="-1"
          aria-label={`${item.kind} ${item.id}`}
          data-testid="board-item"
          data-item={item.id}
          data-kind={item.kind}
          style={`left:${shape(item).x}px;top:${shape(item).y}px;width:${shape(item).w}px;height:${shape(item).h}px`}
          onpointerdown={(e) => grab(item, Grip.Move, e)}
          onpointerenter={() => (boards.hover = item.id)}
          onpointerleave={() => (boards.hover = null)}
          ondblclick={(e) => (e.metaKey || e.ctrlKey ? open(item) : edit(item))}
        >
          <Body {item} editing={editingId === item.id} onwrite={(value) => kind.save(board.id, item.id, value)} onleave={() => (editingId = null)} />
          {#if selected.has(item.id) && boards.selected.length === 1 && editingId === null && item.kind !== ItemKind.Frame && item.kind !== ItemKind.Component}
            {#each GRIPS as grip (grip)}
              <span class="grip" role="slider" aria-label={`Resize ${grip}`} aria-valuenow={item.w} tabindex="-1" data-grip={grip} style={`left:${GRIP_AT[grip][0]}%;top:${GRIP_AT[grip][1]}%;cursor:${grip}-resize`} onpointerdown={(e) => grab(item, grip, e)}></span>
            {/each}
          {/if}
        </div>
      {/each}
      {#if marquee}<div class="marquee" data-testid="board-marquee" style={`left:${marquee.x}px;top:${marquee.y}px;width:${marquee.w}px;height:${marquee.h}px`}></div>{/if}
    </div>
  {/snippet}
  {#snippet hud()}
    {#if serverDown}
      <div class="offline" role="status" data-testid="board-app-offline"><span>{appNote(app)}</span>{#if app === ServerState.Stopped}<button type="button" data-testid="board-app-start" onclick={() => toHost({ kind: ToHost.Server, action: ServerAction.Start })}>{ACTION_LABEL[ServerAction.Start]}</button>{/if}</div>
    {/if}
    {#if board.items.length === 0}
      <div class="empty" class:dim={adding !== null} data-testid="board-empty"><ClipboardList size={20} strokeWidth={1.5} /><b>{board.title}</b><span>Start with a note: add text from the bar above.</span><span>Paste an image or a link, or add a page of your app.</span></div>
    {/if}
    {#if boards.selected.length > 0}
      <div class="adder arrange" role="toolbar" aria-label="Arrange" data-testid="board-arrange">
        {#if boards.selected.length > 1}
          <button type="button" title="Align left" aria-label="Align left" data-testid="board-align-left" onclick={() => alignTo(Align.Left)}><AlignStartVertical size={15} /></button>
          <button type="button" title="Align horizontal centres" aria-label="Align horizontal centres" data-testid="board-align-centre" onclick={() => alignTo(Align.Centre)}><AlignCenterVertical size={15} /></button>
          <button type="button" title="Align right" aria-label="Align right" data-testid="board-align-right" onclick={() => alignTo(Align.Right)}><AlignEndVertical size={15} /></button>
          <button type="button" title="Align top" aria-label="Align top" data-testid="board-align-top" onclick={() => alignTo(Align.Top)}><AlignStartHorizontal size={15} /></button>
          <button type="button" title="Align vertical centres" aria-label="Align vertical centres" data-testid="board-align-middle" onclick={() => alignTo(Align.Middle)}><AlignCenterHorizontal size={15} /></button>
          <button type="button" title="Align bottom" aria-label="Align bottom" data-testid="board-align-bottom" onclick={() => alignTo(Align.Bottom)}><AlignEndHorizontal size={15} /></button>
          <button type="button" title="Distribute horizontally" aria-label="Distribute horizontally" data-testid="board-distribute-h" disabled={boards.selected.length < 3} onclick={() => spreadOut(Axis.Horizontal)}><AlignHorizontalDistributeCenter size={15} /></button>
          <button type="button" title="Distribute vertically" aria-label="Distribute vertically" data-testid="board-distribute-v" disabled={boards.selected.length < 3} onclick={() => spreadOut(Axis.Vertical)}><AlignVerticalDistributeCenter size={15} /></button>
          <span class="sep"></span>
        {/if}
        <button type="button" title="Bring to front (⌘])" aria-label="Bring to front" data-testid="board-front" onclick={() => stack(Layer.Front)}><BringToFront size={15} /></button>
        <button type="button" title="Send to back (⌘[)" aria-label="Send to back" data-testid="board-back" onclick={() => stack(Layer.Back)}><SendToBack size={15} /></button>
      </div>
    {/if}
    <div class="adder" role="toolbar" aria-label="Add to board" data-testid="board-adder">
      <button type="button" title="Add text" aria-label="Add text" data-testid="board-add-text" onclick={() => addEditing({ kind: ItemKind.Text, content: NEW_TEXT, at: landing() })}><TypeIcon size={15} /></button>
      <button type="button" title="Add image" aria-label="Add image" data-testid="board-add-image" onclick={() => picker?.click()}><ImageIcon size={15} /></button>
      <span class="anchor">
        <button type="button" title="Add link" aria-label="Add link" data-testid="board-add-link" onclick={() => (adding = adding === 'link' ? null : 'link')}><LinkIcon size={15} /></button>
        {#if adding === 'link'}
          <form class="url pop" onsubmit={submitLink}><input name="url" type="text" placeholder="Paste a link" aria-label="Link address" data-testid="board-link-input" /></form>
        {/if}
      </span>
      <button type="button" title="Add doc" aria-label="Add doc" data-testid="board-add-doc" onclick={() => addEditing({ kind: ItemKind.Doc, content: '# Untitled\n\n', at: landing() })}><FileText size={15} /></button>
      <span class="anchor">
        <button type="button" title="Add app view" aria-label="Add app view" data-testid="board-add-view" onclick={() => (adding = adding === 'view' ? null : 'view')}><AppWindow size={15} /></button>
        {#if adding === 'view'}
          <form class="viewpick pop" data-testid="board-view-picker" onsubmit={(e) => (e.preventDefault(), addView())}>
            <select aria-label="Page" data-testid="board-view-page" bind:value={viewRoute}>
              {#each pages as page (page.route)}<option value={page.route}>{page.label}</option>{/each}
            </select>
            <select aria-label="Device" data-testid="board-view-device" bind:value={viewDevice}>
              {#each DEVICE_CHOICES as device (device)}<option value={device}>{device}</option>{/each}
            </select>
            <button type="submit" class="go" data-testid="board-view-add">Add</button>
          </form>
        {/if}
      </span>
      <span class="anchor">
        <button type="button" title={boards.frames?.ok === false ? boards.frames.reason : 'Add graphic frame'} aria-label="Add graphic frame" data-testid="board-add-frame" disabled={boards.frames?.ok === false} onclick={() => (adding = adding === 'frame' ? null : 'frame')}><LayoutTemplate size={15} /></button>
        {#if adding === 'frame'}
          <div class="presets pop" data-testid="board-frame-presets">
            {#each FRAME_PRESETS as preset (preset.id)}
              <button type="button" class="preset" data-testid="board-frame-preset" data-preset={preset.id} onclick={() => addFrame(preset)}>{preset.label} <em>{preset.w}×{preset.h}</em></button>
            {/each}
            <form class="custom" onsubmit={submitCustom} data-testid="board-frame-custom">
              <input name="w" type="text" inputmode="numeric" placeholder="W" aria-label="Frame width" data-testid="board-frame-w" />
              <span>×</span>
              <input name="h" type="text" inputmode="numeric" placeholder="H" aria-label="Frame height" data-testid="board-frame-h" />
              <button type="submit" class="preset" data-testid="board-frame-custom-add">Add</button>
            </form>
          </div>
        {/if}
      </span>
      <span class="anchor">
        <button type="button" title="Add component" aria-label="Add component" data-testid="board-add-component" onclick={() => (adding = adding === 'component' ? null : 'component')}><ComponentIcon size={15} /></button>
        {#if adding === 'component'}
          <ComponentPicker rows={components} onpick={pickComponent} />
        {/if}
      </span>
      <span class="sep"></span>
      <button type="button" title="Zoom to fit" aria-label="Zoom to fit" data-testid="board-fit" onclick={() => shell?.fitAll()}><Maximize size={15} /></button>
      <input bind:this={picker} class="file" type="file" accept="image/*" aria-label="Choose an image" data-testid="board-image-input" onchange={pick} />
    </div>
  {/snippet}
</CanvasShell>

<style>
  .label-rename {
    font: inherit;
    color: inherit;
    background: var(--ui-bg, #0f0f0f);
    border: 1px solid var(--ui-border, #2c2c2c);
    border-radius: 4px;
    padding: 0 4px;
    min-width: 120px;
  }

  .custom {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .custom input {
    width: 60px;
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
    outline-offset: calc(3px / var(--zoom));
    user-select: none;
  }

  .item.gone {
    display: none;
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
    outline-offset: calc(3px / var(--zoom));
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

  .missing {
    display: block;
    padding: calc(12px / var(--zoom));
    line-height: 1.5;
  }

  .missing strong {
    display: block;
    color: var(--ui-text);
  }

  .presets {
    display: flex;
    gap: 2px;
    margin-left: 4px;
  }

  .preset {
    width: auto;
    padding: 0 8px;
    font-size: var(--ui-text-sm);
    white-space: nowrap;
  }

  .preset em {
    margin-left: 4px;
    color: var(--ui-text-3);
    font-style: normal;
  }

  .itembar {
    --lift: calc(var(--label) * 1.25 + var(--label-pad) + 6px / var(--zoom));
    position: absolute;
    display: flex;
    align-items: center;
    gap: calc(2px / var(--zoom));
    padding: calc(4px / var(--zoom));
    border-radius: calc(10px / var(--zoom));
    background: var(--ui-panel);
    box-shadow: 0 0 0 calc(1px / var(--zoom)) color-mix(in srgb, var(--ui-text) 8%, transparent), 0 calc(4px / var(--zoom)) calc(18px / var(--zoom)) color-mix(in srgb, #000 12%, transparent);
    transform: translateY(calc(-100% - var(--lift)));
    pointer-events: auto;
  }

  .itembar.below {
    transform: translateY(calc(8px / var(--zoom)));
  }

  .itembar button {
    display: flex;
    align-items: center;
    gap: calc(4px / var(--zoom));
    height: calc(26px / var(--zoom));
    padding: 0 calc(8px / var(--zoom));
    border: 0;
    border-radius: calc(4px / var(--zoom));
    background: none;
    color: var(--ui-text-2);
    font-size: calc(var(--ui-text-sm) / var(--zoom));
    white-space: nowrap;
    cursor: pointer;
  }

  .itembar button:hover:not(:disabled) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .itembar button.on {
    background: var(--ui-accent);
    color: #fff;
  }

  .itembar button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .itembar .rule {
    width: calc(1px / var(--zoom));
    height: calc(16px / var(--zoom));
    margin: 0 calc(4px / var(--zoom));
    background: var(--ui-divider);
  }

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

  .viewpick {
    display: flex;
    gap: 2px;
    margin-left: 4px;
  }

  .viewpick select {
    height: 28px;
    padding: 0 6px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .adder .viewpick .go {
    width: auto;
    padding: 0 10px;
    background: var(--ui-accent);
    color: #fff;
    font-size: var(--ui-text-sm);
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

  .offline {
    position: absolute;
    bottom: 72px;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 4px 4px 12px;
    transform: translateX(-50%);
    white-space: nowrap;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-accent), 0 4px 18px color-mix(in srgb, #000 12%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    pointer-events: auto;
  }

  .offline button {
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }

  .adder {
    position: absolute;
    top: 12px;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent), 0 4px 18px color-mix(in srgb, #000 12%, transparent);
    transform: translateX(-50%);
    pointer-events: auto;
  }

  .adder button {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .anchor {
    position: relative;
    display: flex;
  }

  .adder .pop {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    z-index: 2;
    margin: 0;
    padding: 6px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent), 0 4px 18px color-mix(in srgb, #000 12%, transparent);
  }

  .adder .url input {
    margin: 0;
  }

  .adder.arrange {
    top: 56px;
  }

  .adder button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .adder button:hover:not(:disabled) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .sep {
    width: 1px;
    height: 16px;
    margin: 0 4px;
    background: var(--ui-divider);
  }

  .url input {
    width: 200px;
    height: 28px;
    margin-left: 4px;
    padding: 0 8px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .file {
    display: none;
  }
</style>
