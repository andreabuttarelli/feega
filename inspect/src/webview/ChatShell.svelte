<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import Layers from '@lucide/svelte/icons/layers';
  import Minus from '@lucide/svelte/icons/minus';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import { CHAT_SHELL_SHARE, clampChat, plannedWidth, saveChatWidth, savedChatWidth, type ColumnWidth } from './chat-layout';
  import { Piece, Zone, type ShellPlan } from './shell-plan';
  import { FLOAT_MIN, defaultFloat, raisedRect, saveFloat, savedFloat, shownRect, type Float } from './chat-float';
  import { Edge, moveBy, resizeRect, type Rect } from './window-geometry';
  import { toggle as toggleSwipes } from './swipes/swipe-deck.svelte';
  import { floatBar } from './float-bar.svelte';

  type Props = {
    plan: ShellPlan;
    pieces: Partial<Record<Piece, Snippet>>;
    width: ColumnWidth;
    dragged: number | null;
    resumed: number | null;
    widthKey: string | null;
    panel: boolean;
    panelPx: number;
    page: Snippet;
    pageHidden: boolean;
    thumbing: boolean;
    split: boolean;
    tabs: Snippet;
    pill: Snippet;
    dialogs: Snippet;
    floating: boolean;
    floatKey: string;
    onback: () => void;
  };

  let { plan, pieces, width, dragged = $bindable(), resumed, widthKey, panel, panelPx, page, pageHidden, thumbing, split, tabs, pill, dialogs, floating, floatKey, onback }: Props = $props();

  let shell = $state<HTMLElement | null>(null);
  let dragging = $state(false);

  let shellPx = $state(window.innerWidth);
  const columnPx = $derived(floating ? 0 : (dragged ?? (panel ? panelPx : plannedWidth(plan.widths[width], shellPx))));

  function grab(event: PointerEvent) {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    dragging = true;
  }

  function drag(event: PointerEvent) {
    if (!dragging || !shell) {
      return;
    }
    const box = shell.getBoundingClientRect();
    dragged = clampChat(Math.min(event.clientX - box.left, box.width * CHAT_SHELL_SHARE));
  }

  function release() {
    if (dragging && widthKey !== null && dragged !== null) {
      saveChatWidth(widthKey, dragged);
    }
    dragging = false;
  }

  $effect(() => {
    dragged = resumed ?? (widthKey === null ? null : savedChatWidth(widthKey));
  });

  const EDGES = Object.values(Edge);
  const HEAD_DRAG = '.head-slot';
  const NOT_DRAG = 'button, a, input, textarea, [role="button"]';
  const DragKind = { Move: 'move', Resize: 'resize' } as const;
  type DragKind = (typeof DragKind)[keyof typeof DragKind];
  let float = $state<Float>({ ...defaultFloat({ x: 0, y: 0, w: 1200, h: 800 }) });
  let frame = $state<HTMLElement | null>(null);
  let holding = $state(false);
  let settling = $state(false);

  const areaOf = (): Rect => ({ x: 0, y: 0, w: shell?.clientWidth ?? 1200, h: shell?.clientHeight ?? 800 });
  const raised = $derived(floating && panel);
  const shown = $derived(raised ? raisedRect(float, areaOf()) : shownRect(float));

  $effect(() => {
    if (!floating) {
      return;
    }
    float = savedFloat(floatKey, areaOf());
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

  const commit = (rect: Rect) => {
    float = { ...rect, shrunk: float.shrunk };
    saveFloat(floatKey, float);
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

  function gesture(start: PointerEvent, move: (dx: number, dy: number) => Rect, kind: DragKind) {
    const from = { x: start.clientX, y: start.clientY };
    const captured = capturePointer(start.target, start.pointerId);
    let last = shown;
    let raf = 0;
    holding = true;

    const flush = () => {
      raf = 0;
      paintLive(last, kind);
    };

    const onmove = (event: PointerEvent) => {
      last = move(event.clientX - from.x, event.clientY - from.y);
      if (raf !== 0) {
        return;
      }
      raf = requestAnimationFrame(flush);
    };

    const onup = () => {
      if (raf !== 0) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      releasePointer(captured, start.pointerId);
      window.removeEventListener('pointermove', onmove);
      window.removeEventListener('pointerup', onup);
      window.removeEventListener('pointercancel', onup);
      holding = false;
      clearLive();
      paint(last);
      commit(last);
    };

    window.addEventListener('pointermove', onmove);
    window.addEventListener('pointerup', onup);
    window.addEventListener('pointercancel', onup);
  }

  function headDown(event: PointerEvent) {
    const target = event.target as Element;
    if (!floating || !target.closest(HEAD_DRAG) || target.closest(NOT_DRAG)) {
      return;
    }
    event.preventDefault();
    const start = float;
    const area = areaOf();
    gesture(event, (dx, dy) => moveBy(start, dx, dy, area), DragKind.Move);
  }

  function edgeDown(event: PointerEvent, edge: Edge) {
    event.preventDefault();
    const start = float;
    const area = areaOf();
    gesture(event, (dx, dy) => resizeRect(start, edge, dx, dy, area, FLOAT_MIN), DragKind.Resize);
  }

  $effect(() => {
    floatBar.on = floating && (!float.shrunk || raised);
    floatBar.onshrink = shrink;
    floatBar.onback = onback;

    return () => (floatBar.on = false);
  });

  const shrink = () => {
    float = { ...float, shrunk: !float.shrunk };
    saveFloat(floatKey, float);
  };

  $effect(() => {
    if (floating && !holding) {
      paint(shown);
    }
  });

  let column: HTMLElement | null = null;
  onMount(() => {
    const open = () => float.shrunk && !raised && shrink();
    const watch = new MutationObserver(open);
    column = shell?.querySelector('.chat-column') ?? null;
    column?.addEventListener('focusin', open);
    column && watch.observe(column.querySelector('[data-chat-scroller]') ?? column, { childList: true, subtree: true });

    return () => {
      column?.removeEventListener('focusin', open);
      watch.disconnect();
    };
  });
</script>

{#snippet zone(id: Zone)}
  {#each plan.zones[id] as piece (piece)}{@render pieces[piece]?.()}{/each}
{/snippet}

{@render zone(Zone.Rail)}
<main class="chat-shell" class:dragging class:floating class:shrunk={floating && float.shrunk && !raised} class:holding class:settling bind:this={shell} bind:clientWidth={shellPx} style:--cl-chat="{columnPx}px" style:--cl-chat-max="{CHAT_SHELL_SHARE * 100}%" data-testid="chat-shell" onpointerdown={headDown}>
  {@render zone(Zone.Column)}
  {#if floating}
    <div class="float-frame" bind:this={frame} data-testid="chat-float" data-shrunk={float.shrunk && !raised ? '' : undefined}>
      {#if !float.shrunk || raised}{#each EDGES as edge (edge)}<span class={`grip ${edge}`} role="separator" data-edge={edge} onpointerdown={(event) => edgeDown(event, edge)}></span>{/each}{/if}
      {#if float.shrunk && !raised}
        <div class="float-actions">
          <button type="button" aria-label="Swipes" data-testid="float-swipes" onclick={() => toggleSwipes()}><Layers size={14} /></button>
          <button type="button" aria-label="Open chat" data-testid="float-shrink" onclick={shrink}><Maximize2 size={14} /></button>
          <button type="button" aria-label="Back to the side" data-testid="float-back" onclick={onback}><PanelLeft size={14} /></button>
        </div>
      {/if}
    </div>
  {/if}
  <div class="chat-divider" role="separator" aria-orientation="vertical" aria-label="Resize chat" data-testid="chat-divider" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release}></div>
  {@render tabs()}
  <section class="chat-stage" class:split data-testid="chat-stage">
    <div class="chat-page" class:hidden={pageHidden} class:thumbing>{@render page()}</div>
    {@render zone(Zone.Stage)}
    {@render pill()}
  </section>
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
    grid-template-columns: min(var(--cl-chat), var(--cl-chat-max)) minmax(0, 1fr);
    grid-template-rows: calc(var(--sh-h32) + 2 * var(--sh-gap)) minmax(0, 1fr);
    min-width: 0;
    height: 100%;
    overflow: hidden;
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

  .chat-divider:hover,
  .dragging > .chat-divider {
    background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
  }

  .chat-stage {
    position: relative;
    z-index: 0;
    grid-column: 2;
    grid-row: 2;
    min-width: 0;
    min-height: 0;
    margin: 0 var(--sh-gap) var(--sh-gap);
    overflow: hidden;
    border-radius: var(--sh-r-pane);
    background: var(--cl-stage);
  }

  .chat-stage.split {
    --pill-x: 25%;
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

  .chat-page.hidden.thumbing {
    position: fixed;
    inset: 0 auto auto -10000px;
    width: 640px;
    height: 480px;
  }

  .floating .chat-divider {
    display: none;
  }

  .chat-shell.floating :global(.chat-column) {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 40;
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
  }

  .floating.holding :global(.chat-column),
  .floating.holding .chat-stage,
  .floating.holding .chat-page {
    pointer-events: none;
  }

  .float-frame {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 41;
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

  .grip.n, .grip.s { left: 10px; right: 10px; height: 8px; cursor: ns-resize; }
  .grip.e, .grip.w { top: 10px; bottom: 10px; width: 8px; cursor: ew-resize; }
  .grip.n { top: -4px; }
  .grip.s { bottom: -4px; }
  .grip.e { right: -4px; }
  .grip.w { left: -4px; }
  .grip.ne, .grip.nw, .grip.se, .grip.sw { width: 14px; height: 14px; }
  .grip.ne { top: -5px; right: -5px; cursor: nesw-resize; }
  .grip.nw { top: -5px; left: -5px; cursor: nwse-resize; }
  .grip.se { bottom: -5px; right: -5px; cursor: nwse-resize; }
  .grip.sw { bottom: -5px; left: -5px; cursor: nesw-resize; }

  @keyframes settle {
    from {
      opacity: 0.6;
      transform: translate3d(-14px, 8px, 0);
    }
  }

  @media not (prefers-reduced-motion: reduce) {
    .settling :global(.chat-column) {
      animation: settle 240ms cubic-bezier(0.16, 1, 0.3, 1);
    }
  }

  .dragging {
    cursor: col-resize;
  }

  .dragging .chat-stage,
  .dragging .chat-page {
    pointer-events: none;
  }
</style>
