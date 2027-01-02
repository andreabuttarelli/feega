<script lang="ts">
  import { onMount, untrack, type ComponentProps, type Snippet } from 'svelte';
  import Layers from '@lucide/svelte/icons/layers';
  import Minus from '@lucide/svelte/icons/minus';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import { CHAT_SHELL_SHARE, clampChat, plannedWidth, saveChatWidth, savedChatWidth, type ColumnWidth } from './chat-layout';
  import { Piece, Zone, type ShellPlan } from './shell-plan';
  import { FLOAT_MIN, defaultFloat, floatFrom, saveFloat, savedFloat, shownRect, type Float } from './chat-float';
  import { EDGE_CURSORS, EDGES, Edge, clampRect, moveBy, resizeRect, type Rect } from './window-geometry';
  import { toggle as toggleSwipes } from './swipes/swipe-deck.svelte';
  import { chatDock, floatBar } from './float-bar.svelte';
  import { ChatSide } from '../view-places';
  import { LIFT_PX, NOT_DRAG, dropSide, ghostStyle } from './chat-drop';
  import { lockSelect } from './no-select';
  import type { Room } from './pane-layout';
  import ViewArea from './ViewArea.svelte';
  import { chatPanels } from './chat-panels-state.svelte';
  import { ChatZ } from './chat-stack';

  type Props = {
    plan: ShellPlan;
    pieces: Partial<Record<Piece, Snippet>>;
    width: ColumnWidth;
    dragged: number | null;
    resumed: number | null;
    widthKey: string | null;
    page: Snippet;
    pageHidden: boolean;
    projectDrawn: boolean;
    thumbing: boolean;
    side: ChatSide;
    onside: (side: ChatSide) => void;
    onfloat?: () => void;
    room: Room;
    chatPx?: number;
    floatAt?: Rect | null;
    left?: number;
    views: Omit<ComponentProps<typeof ViewArea>, 'stage' | 'over'>;
    pill: Snippet;
    over: Snippet;
    dialogs: Snippet;
    bar?: Snippet;
    floating: boolean;
    alone?: boolean;
    bare?: boolean;
    floatKey: string;
    resumedFloat?: Float | null;
    onfloatchange?: (one: Float) => void;
    onback: () => void;
  };

  let { plan, pieces, width, dragged = $bindable(), resumed, widthKey, page, pageHidden, projectDrawn, thumbing, side, onside, onfloat, room = $bindable(), chatPx = $bindable(0), floatAt = $bindable(null), left = $bindable(0), views, pill, over, dialogs, bar, floating, alone = false, bare = false, floatKey, resumedFloat = null, onfloatchange = () => undefined, onback }: Props = $props();

  let shell = $state<HTMLElement | null>(null);
  let dragging = $state(false);
  let unlockDrag: (() => void) | null = null;
  let stopGesture: (() => void) | null = null;

  const PART_MS = 460;
  let parting = $state(false);
  let wasAlone = untrack(() => alone);

  $effect.pre(() => {
    if (alone === wasAlone) {
      return;
    }
    wasAlone = alone;
    parting = true;
    const id = setTimeout(() => (parting = false), PART_MS);

    return () => clearTimeout(id);
  });

  let shellPx = $state(window.innerWidth);
  let shellH = $state(window.innerHeight);
  let barH = $state(0);
  const barPx = $derived(bar && !bare ? barH : 0);
  const right = $derived(side === ChatSide.Right);
  const dockPx = $derived(dragged ?? plannedWidth(plan.widths[width], shellPx));
  const columnPx = $derived(floating || bare ? 0 : dockPx);
  const outerPx = $derived(floating || alone || bare ? 0 : chatPanels.outer);
  const sidePx = $derived(bare ? { left: 0, right: 0 } : chatPanels.insets);

  $effect(() => {
    chatPx = Math.min(columnPx, shellPx * CHAT_SHELL_SHARE);
    room = { w: shellPx - chatPx - outerPx, h: shellH - barPx };
  });

  $effect(() => {
    shellPx;
    left = shell?.getBoundingClientRect().left ?? 0;
  });

  function grab(event: PointerEvent) {
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    unlockDrag?.();
    unlockDrag = lockSelect();
    dragging = true;
  }

  function drag(event: PointerEvent) {
    if (!dragging || !shell) {
      return;
    }
    const box = shell.getBoundingClientRect();
    dragged = clampChat(Math.min((right ? box.right - event.clientX : event.clientX - box.left) - outerPx, box.width * CHAT_SHELL_SHARE));
  }

  function release() {
    unlockDrag?.();
    unlockDrag = null;
    if (dragging && widthKey !== null && dragged !== null) {
      saveChatWidth(widthKey, dragged);
    }
    dragging = false;
  }

  $effect(() => {
    dragged = resumed ?? (widthKey === null ? null : savedChatWidth(widthKey));
  });

  const HEAD_DRAG = '.head-slot';
  const GRIP = '[data-chat-grip]';
  const DragKind = { Move: 'move', Resize: 'resize' } as const;
  type DragKind = (typeof DragKind)[keyof typeof DragKind];
  let float = $state<Float>({ ...defaultFloat({ x: 0, y: 0, w: 1200, h: 800 }) });
  let remembered = $state.raw<Float | null>(null);
  let frame = $state<HTMLElement | null>(null);
  let holding = $state(false);
  let settling = $state(false);

  const areaOf = (): Rect => ({ x: 0, y: barPx, w: shell?.clientWidth || 1200, h: (shell?.clientHeight || 800) - barPx });
  const shown = $derived(shownRect(float));

  $effect(() => {
    const at = floating ? shell?.getBoundingClientRect() : undefined;
    floatAt = at ? { ...shown, x: shown.x + at.left, y: shown.y + at.top } : null;
  });

  $effect(() => {
    if (!floating) {
      return;
    }
    const saved = untrack(() => remembered) ?? resumedFloat;
    const next = saved ? floatFrom(JSON.stringify(saved), areaOf(), untrack(() => side)) : savedFloat(floatKey, areaOf(), untrack(() => side));
    float = next;
    untrack(() => onfloatchange(next));
  });

  $effect(() => {
    const w = shellPx;
    const h = shellH;
    if (!floating || w <= 0 || h <= barPx) {
      return;
    }
    const area = { x: 0, y: barPx, w, h: h - barPx };
    const currentFloat = untrack(() => float);
    const next = { ...clampRect(currentFloat, area, FLOAT_MIN), shrunk: currentFloat.shrunk };
    if (next.x === currentFloat.x && next.y === currentFloat.y && next.w === currentFloat.w && next.h === currentFloat.h) {
      return;
    }
    float = next;
    untrack(() => onfloatchange(next));
  });

  $effect(() => {
    floating;
    settling = true;
    const id = setTimeout(() => (settling = false), 260);

    return () => clearTimeout(id);
  });

  const paint = (rect: Rect) => {
    shell?.style.setProperty('--fx', `${rect.x}px`);
    shell?.style.setProperty('--fy', `${rect.y}px`);
    shell?.style.setProperty('--fw', `${rect.w}px`);
    shell?.style.setProperty('--fh', `${rect.h}px`);
  };

  const columnEl = () => column ?? (column = shell?.querySelector<HTMLElement>('.chat-column') ?? null);

  const paintLive = (rect: Rect, kind: DragKind) => {
    const move = `translate3d(${rect.x}px, ${rect.y}px, 0)`;
    for (const el of [columnEl(), frame]) {
      if (!el) {
        continue;
      }
      el.style.transform = move;
      if (kind === DragKind.Resize) {
        el.style.width = `${rect.w}px`;
        el.style.height = `${rect.h}px`;
      }
    }
  };

  const clearLive = () => {
    for (const el of [columnEl(), frame]) {
      if (!el) {
        continue;
      }
      el.style.transform = '';
      el.style.width = '';
      el.style.height = '';
    }
  };

  const keepFloat = (next: Float) => {
    remembered = next;
    saveFloat(floatKey, next);
    onfloatchange(next);
  };

  const commit = (rect: Rect) => {
    float = { ...rect, shrunk: float.shrunk };
    keepFloat(float);
  };

  function capturePointer(target: EventTarget | null, id: number) {
    if (!(target instanceof Element)) {
      return null;
    }
    try {
      target.setPointerCapture(id);
      return target;
    } catch {
      return null;
    }
  }

  function releasePointer(target: Element | null, id: number) {
    if (!target) {
      return;
    }
    try {
      if (target.hasPointerCapture(id)) {
        target.releasePointerCapture(id);
      }
    } catch {
      return;
    }
  }

  type Docking = { box: DOMRect; done: (side: ChatSide) => void };

  function gesture(start: PointerEvent, move: (dx: number, dy: number) => Rect, kind: DragKind, docking: Docking | null = null) {
    stopGesture?.();
    const unlock = lockSelect();
    const from = { x: start.clientX, y: start.clientY };
    let moved = kind !== DragKind.Move;
    let captured = moved ? capturePointer(start.target, start.pointerId) : null;
    let last = shown;
    let raf = 0;
    holding = moved;

    const flush = () => {
      raf = 0;
      paintLive(last, kind);
    };

    const sideAt = (event: PointerEvent) => (docking ? dropSide(event.clientX, { x: docking.box.left, w: docking.box.width }) : null);

    const onmove = (event: PointerEvent) => {
      const dx = event.clientX - from.x;
      const dy = event.clientY - from.y;
      if (!moved) {
        if (Math.hypot(dx, dy) < LIFT_PX) {
          return;
        }
        moved = true;
        holding = true;
        captured = capturePointer(start.target, start.pointerId);
      }
      last = move(dx, dy);
      landing = sideAt(event);
      if (raf !== 0) {
        return;
      }
      raf = requestAnimationFrame(flush);
    };

    const cleanup = () => {
      landing = null;
      if (raf !== 0) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      releasePointer(captured, start.pointerId);
      window.removeEventListener('pointermove', onmove);
      window.removeEventListener('pointerup', onup);
      window.removeEventListener('pointercancel', onup);
      holding = false;
      unlock();
      stopGesture = null;
    };

    const onup = (event: PointerEvent) => {
      const chosen = moved ? sideAt(event) : null;
      cleanup();
      if (!moved) {
        return;
      }
      clearLive();
      paint(last);
      commit(last);
      chosen !== null && docking?.done(chosen);
    };

    stopGesture = cleanup;
    window.addEventListener('pointermove', onmove);
    window.addEventListener('pointerup', onup);
    window.addEventListener('pointercancel', onup);
  }

  let landing = $state<ChatSide | null>(null);
  let lifting = $state(false);

  const dock = (chosen: ChatSide) => {
    chosen !== side && onside(chosen);
    floating && onback();
  };

  function floatAtPointer(event: PointerEvent, box: DOMRect) {
    const area = areaOf();
    const start = defaultFloat(area, side);

    return moveBy(start, event.clientX - box.left - start.w / 2 - start.x, event.clientY - box.top - start.y, area);
  }

  function floatUnder(event: PointerEvent, box: DOMRect) {
    keepFloat({ ...floatAtPointer(event, box), shrunk: false });
    onfloat?.();
  }

  function liftChat(start: PointerEvent) {
    stopGesture?.();
    const unlock = lockSelect();
    const target = start.target as Element;
    const box = shell!.getBoundingClientRect();
    let lifted = false;
    start.preventDefault();

    const onmove = (event: PointerEvent) => {
      if (!lifted && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < LIFT_PX) {
        return;
      }
      !lifted && capturePointer(target, start.pointerId);
      lifted = true;
      lifting = true;
      landing = dropSide(event.clientX, { x: box.left, w: box.width });
    };

    const finish = () => {
      releasePointer(target, start.pointerId);
      window.removeEventListener('pointermove', onmove);
      window.removeEventListener('pointerup', onup);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('keydown', onkey, true);
      landing = null;
      lifting = false;
      unlock();
      stopGesture = null;
    };

    const onup = (event: PointerEvent) => {
      const chosen = dropSide(event.clientX, { x: box.left, w: box.width });
      finish();
      if (!lifted) {
        return;
      }
      chosen === null ? floatUnder(event, box) : dock(chosen);
    };
    const onkey = (event: KeyboardEvent) => event.key === 'Escape' && (event.stopPropagation(), finish());

    stopGesture = finish;
    window.addEventListener('pointermove', onmove);
    window.addEventListener('pointerup', onup);
    window.addEventListener('pointercancel', finish);
    window.addEventListener('keydown', onkey, true);
  }

  $effect(() => {
    chatDock.top = barPx > 0 ? (shell?.getBoundingClientRect().top ?? 0) + barPx : 0;

    return () => (chatDock.top = 0);
  });

  $effect(() => {
    chatDock.side = side;
    chatDock.onside = dock;

    return () => (chatDock.onside = null);
  });

  function headDown(event: PointerEvent) {
    const target = event.target as Element;
    if (!target.closest(HEAD_DRAG) || (target.closest(NOT_DRAG) && !target.closest(GRIP))) {
      return;
    }
    if (alone) {
      return;
    }
    if (!floating) {
      liftChat(event);
      return;
    }
    event.preventDefault();
    const start = float;
    const area = areaOf();
    const box = shell!.getBoundingClientRect();
    gesture(event, (dx, dy) => moveBy(start, dx, dy, area), DragKind.Move, { box, done: dock });
  }

  function edgeDown(event: PointerEvent, edge: Edge) {
    event.preventDefault();
    const start = float;
    const area = areaOf();
    gesture(event, (dx, dy) => resizeRect(start, edge, dx, dy, area, FLOAT_MIN), DragKind.Resize);
  }

  $effect(() => {
    floatBar.on = floating && !float.shrunk;
    floatBar.onback = onback;

    return () => (floatBar.on = false);
  });

  const shrink = () => {
    float = { ...float, shrunk: !float.shrunk };
    keepFloat(float);
  };

  $effect(() => {
    if (floating && !holding) {
      paint(shown);
    }
  });

  let column: HTMLElement | null = null;
  onMount(() => {
    const open = () => float.shrunk && shrink();
    const watch = new MutationObserver(open);
    column = shell?.querySelector('.chat-column') ?? null;
    column?.addEventListener('focusin', open);
    column && watch.observe(column.querySelector('[data-chat-scroller]') ?? column, { childList: true, subtree: true });

    return () => {
      unlockDrag?.();
      unlockDrag = null;
      stopGesture?.();
      column?.removeEventListener('focusin', open);
      watch.disconnect();
    };
  });
</script>

{#snippet zone(id: Zone)}
  {#each plan.zones[id] as piece (piece)}{@render pieces[piece]?.()}{/each}
{/snippet}

{#snippet stage()}
  <div class="chat-page" class:hidden={pageHidden} class:away={!projectDrawn} inert={!projectDrawn} class:thumbing>{@render page()}</div>
  {@render zone(Zone.Stage)}
  {@render pill()}
{/snippet}

{@render zone(Zone.Rail)}
<main class="chat-shell" class:chat-right={right} class:barred={bar} class:bare class:lifting class:dragging class:floating class:alone={alone && !floating} class:parting class:shrunk={floating && float.shrunk} class:holding class:settling bind:this={shell} bind:clientWidth={shellPx} bind:clientHeight={shellH} style:--cl-chat="{columnPx}px" style:--room="{room.w}px" style:--cl-chat-max="{CHAT_SHELL_SHARE * 100}%" style:--dock-l="{sidePx.left}px" style:--dock-r="{sidePx.right}px" style:--hidden-chat="{dockPx}px" style:--outer="{outerPx}px" style:--float-z={ChatZ.Floating} data-testid="chat-shell" onpointerdown={headDown}>
  {#if bar}
    <div class="shell-bar" data-testid="shell-bar" bind:clientHeight={barH} style:--dock-l="{chatPanels.insets.left}px">{@render bar()}</div>
  {/if}
  {@render zone(Zone.Column)}
  {#if floating}
    <div class="float-frame" bind:this={frame} data-testid="chat-float" data-shrunk={float.shrunk ? '' : undefined}>
      {#if !float.shrunk}{#each EDGES as edge (edge)}<span class={`grip ${edge}`} role="separator" data-edge={edge} style:cursor={EDGE_CURSORS[edge]} onpointerdown={(event) => edgeDown(event, edge)}></span>{/each}{/if}
      {#if float.shrunk}
        <div class="float-actions">
          <button type="button" aria-label="Swipes" data-testid="float-swipes" onclick={() => toggleSwipes()}><Layers size={14} /></button>
          <button type="button" aria-label="Open chat" data-testid="float-shrink" onclick={shrink}><Maximize2 size={14} /></button>
          <button type="button" aria-label="Back to the side" data-testid="float-back" onclick={onback}>{#if right}<PanelRight size={14} />{:else}<PanelLeft size={14} />{/if}</button>
        </div>
      {/if}
    </div>
  {/if}
  <div class="chat-divider" role="separator" aria-orientation="vertical" aria-label="Resize chat" data-testid="chat-divider" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release}></div>
  <ViewArea {...views} {stage} {over} inert={alone} />
  {#if lifting}<div class="lift-shield"></div>{/if}
  {#if landing}<div class="landing dock-hint" style={ghostStyle(landing, dockPx, barPx)} data-testid="chat-landing" data-side={landing}></div>{/if}
  {@render dialogs()}
</main>

<style>
  .chat-shell {
    --float-gap: 16px;
    --top-row: 0px;
    --canvas-top: 0px;
    --strip-height: 36px;
    position: relative;
    display: grid;
    flex: 1 1 0;
    grid-template-columns: calc(min(var(--cl-chat), var(--cl-chat-max)) + var(--outer)) minmax(0, 1fr);
    grid-template-rows: calc(var(--sh-h32) + 2 * var(--sh-gap)) minmax(0, 1fr);
    min-width: 0;
    height: 100%;
    overflow: hidden;
  }

  .shell-bar {
    position: relative;
    z-index: 44;
    display: flex;
    grid-column: 1 / -1;
    grid-row: 1;
    align-items: center;
    box-sizing: border-box;
    min-width: 0;
    height: calc(var(--sh-h32) + 2 * var(--sh-gap));
    padding: 0 var(--sh-gap) 0 calc(var(--rail-gap) + 12px);
    -webkit-app-region: drag;
  }

  .shell-bar > :global(.bar-lead) {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: 6px;
    min-width: 0;
    margin-right: 16px;
  }

  .shell-bar :global(.branch-slot) {
    position: relative;
    display: flex;
  }

  .shell-bar :global(.chats-anchor) {
    display: flex;
  }

  .shell-bar :global(.chats svg) {
    flex: none;
    width: 14px;
    height: 14px;
  }


  @media (max-width: 900px) {
    .shell-bar :global(.chats .label) {
      display: none;
    }
  }

  .shell-bar :global(.branch-slot > .switcher) {
    max-width: none;
  }

  .shell-bar > :global(.bar[data-testid='tab-bar']) {
    flex: 1;
    height: 100%;
    margin: 0;
    padding: 0;
  }

  .barred > :global(.view-area) {
    --strip: 0px;
    grid-row: 2;
  }

  .barred:not(.floating) > :global(.chat-column) {
    grid-row: 2;
    margin-top: 0;
  }

  .barred > .chat-divider {
    grid-row: 2;
  }

  .chat-shell.bare {
    grid-template: 0 minmax(0, 1fr) / minmax(0, 1fr);
  }

  .bare > .shell-bar {
    height: 0;
    visibility: hidden;
  }

  .bare > .shell-bar :global(:is(.fmenu, .panel)) {
    visibility: visible;
  }

  .bare > :global(.view-area) {
    grid-column: 1;
    margin: 0;
  }

  .bare > :global(.chat-column) {
    position: absolute;
    width: var(--hidden-chat);
    height: 100%;
    visibility: hidden;
  }

  .bare > :global(.chat-column *) {
    visibility: hidden !important;
  }

  .bare > .chat-divider {
    display: none;
  }

  .chat-divider {
    z-index: 42;
    grid-column: 2;
    grid-row: 1 / -1;
    width: 14px;
    margin-left: -3px;
    border-radius: 7px;
    cursor: col-resize;
    touch-action: none;
    -webkit-app-region: no-drag;
  }

  .chat-right {
    grid-template-columns: minmax(0, 1fr) calc(min(var(--cl-chat), var(--cl-chat-max)) + var(--sh-gap) + var(--outer));
  }

  .chat-right > :global(.chat-column) {
    grid-column: 2;
    margin-inline: 0 calc(var(--sh-gap) + var(--outer));
  }

  .chat-shell:not(.chat-right) > :global(.chat-column) {
    margin-left: calc(var(--rail-gap) + var(--outer));
  }

  .chat-right > :global(.view-area) {
    grid-column: 1;
    margin-left: calc(var(--rail-gap) - var(--pad) + var(--dock-l, 0px));
  }

  .chat-right > .chat-divider {
    grid-column: 1;
    justify-self: end;
    margin: 0 -3px 0 0;
  }

  .chat-right.floating > :global(.chat-column) {
    grid-column: 1;
  }

  .chat-shell:not(.floating) :global(.chat-column .head-slot) {
    cursor: grab;
  }

  .lifting,
  .lifting :global(.chat-column .head-slot) {
    cursor: grabbing;
    user-select: none;
  }

  .lifting :global(.chat-column .head-slot [data-chat-grip]),
  .floating.holding :global(.chat-column .head-slot [data-chat-grip]) {
    opacity: 1;
    cursor: grabbing;
  }

  .lifting > :global(.chat-column) {
    opacity: 0.6;
  }

  .lift-shield {
    position: fixed;
    z-index: 69;
    inset: 0;
  }

  .landing {
    position: absolute;
    z-index: 70;
    box-sizing: border-box;
    pointer-events: none;
    transition:
      left 0.18s ease,
      top 0.18s ease,
      width 0.18s ease,
      height 0.18s ease;
    pointer-events: none;
  }

  .chat-divider:hover,
  .dragging > .chat-divider {
    background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
  }

  .parting > .chat-divider {
    pointer-events: none;
    background: none;
  }

  .chat-page {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  }

  .chat-page.hidden {
    visibility: hidden;
  }

  .chat-page.away {
    opacity: 0;
  }

  .chat-page.hidden.thumbing {
    position: fixed;
    inset: 0 auto auto -10000px;
    width: 640px;
    height: 480px;
  }

  .chat-shell.alone {
    grid-template-columns: 100% minmax(0, 1fr);
  }

  .chat-shell.alone.chat-right {
    grid-template-columns: minmax(0, 1fr) 100%;
  }

  .chat-shell.alone > :global(.chat-column) {
    margin-right: calc(var(--sh-gap) + var(--dock-r));
    margin-left: calc(var(--rail-gap) + var(--dock-l));
  }

  .chat-shell.alone :global(.chat-column .head-slot) {
    cursor: default;
  }

  .alone > :global(.view-area),
  .parting > :global(.view-area) {
    --beside: calc(2 * var(--pad));
    justify-self: start;
    width: calc(var(--room) - var(--beside) - var(--dock-l, 0px) - var(--dock-r, 0px));
  }

  .alone.chat-right > :global(.view-area),
  .parting.chat-right > :global(.view-area) {
    --beside: calc(var(--rail-gap) + var(--sh-gap));
    justify-self: end;
  }

  .alone > :global(.view-area) {
    visibility: hidden;
    opacity: 0;
  }

  .alone > .chat-divider,
  .floating .chat-divider {
    display: none;
  }

  .chat-shell.floating :global(.chat-column) {
    position: absolute;
    top: 0;
    left: 0;
    z-index: var(--float-z);
    width: var(--fw);
    height: var(--fh);
    margin: 0;
    transform: translate3d(var(--fx), var(--fy), 0);
    box-shadow: 0 18px 60px rgb(0 0 0 / 0.5);
    will-change: transform;
  }

  .floating :global(.chat-column .head-slot) {
    cursor: grab;
  }

  .floating.holding :global(.chat-column .head-slot) {
    cursor: grabbing;
  }

  .floating.shrunk :global(.chat-column .head-slot) {
    display: none;
  }

  .floating.shrunk :global(.chat-column .pane) {
    justify-content: flex-end;
  }

  .floating.holding {
    cursor: grabbing;
    user-select: none;
  }

  .floating.holding :global(.chat-column),
  .floating.holding :global(.chat-stage),
  .floating.holding .chat-page {
    pointer-events: none;
  }

  .float-frame {
    position: absolute;
    top: 0;
    left: 0;
    z-index: var(--float-z);
    width: var(--fw);
    height: var(--fh);
    transform: translate3d(var(--fx), var(--fy), 0);
    pointer-events: none;
    will-change: transform;
  }

  .float-actions {
    position: absolute;
    top: 6px;
    right: 8px;
    display: flex;
    gap: 2px;
    pointer-events: auto;
  }

  .float-shrunk .float-actions,
  [data-shrunk] .float-actions {
    top: -26px;
  }

  .float-actions button {
    display: grid;
    place-items: center;
    width: var(--sh-h28);
    height: var(--sh-h28);
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .float-actions button:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .grip {
    position: absolute;
    pointer-events: auto;
    touch-action: none;
  }

  .grip.n, .grip.s { left: 10px; right: 10px; height: 8px; }
  .grip.e, .grip.w { top: 10px; bottom: 10px; width: 8px; }
  .grip.n { top: -4px; }
  .grip.s { bottom: -4px; }
  .grip.e { right: -4px; }
  .grip.w { left: -4px; }
  .grip.ne, .grip.nw, .grip.se, .grip.sw { width: 14px; height: 14px; }
  .grip.ne { top: -5px; right: -5px; }
  .grip.nw { top: -5px; left: -5px; }
  .grip.se { bottom: -5px; right: -5px; }
  .grip.sw { bottom: -5px; left: -5px; }

  @keyframes settle {
    from {
      opacity: 0.6;
      transform: translate3d(-14px, 8px, 0);
    }
  }

  @media not (prefers-reduced-motion: reduce) {
    .parting,
    .parting > :global(.chat-column),
    .parting > :global(.view-area) {
      transition:
        grid-template-columns 440ms cubic-bezier(0.16, 1, 0.3, 1),
        margin 440ms cubic-bezier(0.16, 1, 0.3, 1),
        opacity 300ms ease,
        visibility 300ms;
    }

    .settling :global(.chat-column) {
      animation: settle 240ms cubic-bezier(0.16, 1, 0.3, 1);
    }
  }

  .dragging {
    cursor: col-resize;
  }

  .dragging :global(.chat-stage),
  .dragging :global(.view-body),
  .dragging .chat-page {
    pointer-events: none;
  }
</style>
