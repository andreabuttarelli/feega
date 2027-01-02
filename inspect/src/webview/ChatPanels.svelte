<script lang="ts">
  import { onDestroy, onMount, untrack, type ComponentProps } from 'svelte';
  import { fade } from 'svelte/transition';
  import { ToHost, type ChatRow } from '../messages';
  import { QUICK_ASK_SLUG, type AgentDef } from '../agents/agent-def';
  import ChatFace from './ChatFace.svelte';
  import { markSideChat } from './side-chat';
  import { dropSide } from './chat-drop';
  import { ChatSide } from '../view-places';
  import { chatDock } from './float-bar.svelte';
  import ChatPanelHead from './ChatPanelHead.svelte';
  import { nameOf } from './chat-face';
  import type { FaceProps } from './chat-registry.svelte';
  import { chatState, forget, type ChatState } from './ai-state.svelte';
  import { openIn, speakingFor } from './chat-actions';
  import { EDGE, PanelMode, PanelSide, RAIL_PX, canDock, close, forgetChat, front, move, onePlace, retarget, rectsOf, resizePanel, setMode, setSide, type Panel, type PanelRect, type Viewport, dropPanel, dockHint, placeChats, type Point } from './chat-panels';
  import { ChatZ, floatingZ } from './chat-stack';
  import { EDGE_CURSORS, EDGES, Edge } from './window-geometry';
  import { lockSelect } from './no-select';
  import { LIFT_PX, NOT_DRAG } from './chat-drop';
  import { chatPanels } from './chat-panels-state.svelte';
  import { openChats } from './open-chats.svelte';
  import { chatFaces } from './chat-faces.svelte';

  type Props = { shared: FaceProps['shared']; defs: AgentDef[]; fallback: AgentDef; chats: ChatRow[]; listed: boolean; main: string | null; fresh?: string[] };

  let { shared, defs, fallback, chats, listed, main, fresh = [] }: Props = $props();

  $effect.pre(() => chatFaces.hear(chats));

  const PANEL_SIDE = { [ChatSide.Left]: PanelSide.Left, [ChatSide.Right]: PanelSide.Right };
  const DIVIDER_W = 14;
  const DIVIDER_INSET = 3;
  const GRIP = '[data-chat-grip]';
  markSideChat();

  let width = $state(0);
  let height = $state(0);
  let column = $state({ x: 0, w: 0, side: PanelSide.Left });
  let dragging = $state<{ key: number; header: HTMLElement; dx: number; dy: number; x: number; y: number; moved: boolean } | null>(null);
  let resizing = $state<{ key: number; edge: Edge; x: number; y: number; rect: PanelRect } | null>(null);
  let ghost = $state<PanelRect | null>(null);
  let stores = $state.raw(new Map<string, ChatState>());
  let unlockSelect: (() => void) | null = null;
  let lifted: { section: HTMLElement; at: Point; frame: number } | null = null;
  let standalone = $state(false);
  let shellLeft = $state(RAIL_PX);

  const top = $derived(chatDock.top > 0 ? chatDock.top - EDGE : 0);
  const view = $derived<Viewport>({ w: width, h: height - top, main: column, left: Math.max(shellLeft, EDGE), noStage: standalone });
  const layout = $derived(chatPanels.layout);
  const rects = $derived(rectsOf(layout, view));
  const ordered = $derived([...layout.panels].sort((a, b) => a.key - b.key));
  const floating = $derived(layout.panels.filter((one) => one.mode !== PanelMode.Docked));

  const zOf = (panel: Panel): number => (panel.mode === PanelMode.Docked ? ChatZ.Docked : floatingZ(1 + floating.indexOf(panel)));

  function restingBox(el: HTMLElement) {
    const parentLeft = el.offsetParent?.getBoundingClientRect().left ?? 0;

    return { left: parentLeft + el.offsetLeft, width: el.getBoundingClientRect().width };
  }

  function measure() {
    const found = document.querySelector<HTMLElement>('[data-testid="chat-column"]');
    if (!found) {
      return;
    }
    shellLeft = found.closest('.chat-shell')?.getBoundingClientRect().left ?? RAIL_PX;
    const floated = found.closest('.chat-shell.floating') !== null;
    const box = floated ? { left: Math.max(shellLeft, EDGE) - EDGE, width: 0 } : restingBox(found);
    const pushed = parseFloat(getComputedStyle(found).getPropertyValue('--outer')) || 0;
    const alone = found.closest('.chat-shell.alone') !== null;
    const side = !floated && chatDock.side === ChatSide.Right ? PanelSide.Right : PanelSide.Left;
    const next = { x: side === PanelSide.Left ? box.left - pushed : box.left + pushed, w: box.width, side };
    standalone = alone;
    if (next.x !== column.x || next.w !== column.w) {
      column = next;
    }
  }

  $effect(() => {
    width;
    layout;
    chatDock.side;
    const watcher = new ResizeObserver(() => measure());
    const found = document.querySelector('[data-testid="chat-column"]');
    [found, found?.parentElement].forEach((el) => el && watcher.observe(el));
    untrack(measure);

    return () => watcher.disconnect();
  });

  $effect(() => {
    const placed = placeChats(layout, view);
    chatPanels.inset(placed.insets, placed.outer);
  });

  onMount(() =>
    openChats.hold(() =>
      chatPanels.layout.panels.map((panel) => ({
        chat: stores.get(panel.chat)?.chat ?? panel.chat,
        front: () => chatPanels.set(front(chatPanels.layout, panel.key)),
        drop: () => (chatPanels.held.delete(panel.key), chatPanels.set(close(chatPanels.layout, panel.key)))
      }))
    )
  );

  $effect(() => {
    const single = onePlace(layout, main);
    untrack(() => chatPanels.set(single));
  });

  $effect(() => {
    const moved = layout.panels.flatMap((panel) => {
      const now = stores.get(panel.chat)?.chat;

      return now && now !== panel.chat && chats.some((one) => one.id === now) ? [{ panel, now }] : [];
    });
    untrack(() => moved.forEach(({ panel, now }) => renameChat(panel, now)));
  });

  function renameChat(panel: Panel, chat: string) {
    const next = new Map(stores);
    next.set(chat, next.get(panel.chat)!);
    next.delete(panel.chat);
    stores = next;
    chatPanels.set(retarget(chatPanels.layout, panel.key, chat));
  }

  function release(chat: string, store: ChatState) {
    if (chat !== main) {
      shared.tohost({ kind: ToHost.AiRelease, chat });
    }
    forget(store);
  }

  const listedOnce = new Set<string>();

  const missing = (chat: string): boolean => {
    const store = stores.get(chat);

    return listedOnce.has(chat) || (store !== undefined && store.shown && store.chat === null);
  };

  $effect(() => {
    if (!listed) {
      return;
    }
    const live = new Set(chats.map((one) => one.id));
    const gone = layout.panels.map((one) => one.chat).filter((chat) => !live.has(chat) && missing(chat));
    live.forEach((chat) => listedOnce.add(chat));
    gone.length > 0 && untrack(() => chatPanels.set(gone.reduce(forgetChat, layout)));
  });

  $effect(() => {
    const wanted = layout.panels.map((one) => one.chat);
    if (!listed) {
      return;
    }
    untrack(() => {
      const next = new Map(stores);
      [...next].filter(([chat]) => !wanted.includes(chat)).forEach(([chat, store]) => (release(chat, store), next.delete(chat)));
      wanted
        .filter((chat) => !next.has(chat))
        .forEach((chat) => {
          const store = chatState();
          next.set(chat, store);
          openIn(store, shared.tohost, chat);
        });
      stores = next;
    });
  });

  onDestroy(() => {
    lifted && cancelAnimationFrame(lifted.frame);
    unlockSelect?.();
    unlockSelect = null;
    stores.forEach((store, chat) => release(chat, store));
    chatPanels.inset({ left: 0, right: 0 });
  });

  const defOf = (chat: string): AgentDef => defs.find((def) => def.slug === (chats.find((one) => one.id === chat)?.slug ?? QUICK_ASK_SLUG)) ?? fallback;

  const titleOf = (chat: string): string => nameOf(chats, chat);

  const placeOf = (chat: string): string | undefined => chats.find((one) => one.id === chat)?.place;

  function touch(panel: Panel) {
    chatPanels.held.add(panel.key);
    chatPanels.set(front(chatPanels.layout, panel.key));
  }

  function leave(panel: Panel, event: FocusEvent) {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
      chatPanels.held.delete(panel.key);
    }
  }

  function grab(panel: Panel, event: PointerEvent) {
    const rect = rects.get(panel.key)!;
    const target = event.target as HTMLElement;
    if (target.closest(NOT_DRAG) && !target.closest(GRIP)) {
      return;
    }
    event.preventDefault();
    chatPanels.held.add(panel.key);
    unlockSelect?.();
    unlockSelect = lockSelect();
    dragging = { key: panel.key, header: event.currentTarget as HTMLElement, dx: event.clientX - rect.x, dy: event.clientY - rect.y, x: event.clientX, y: event.clientY, moved: false };
  }

  const atPointer = (event: PointerEvent): Point => ({ x: event.clientX - dragging!.dx, y: event.clientY - dragging!.dy });

  const sideAt = (event: PointerEvent): ChatSide | null => (dragging?.moved ? dropSide(event.clientX, { x: view.left!, w: width - view.left! }) : null);

  function drag(event: PointerEvent) {
    if (!dragging) {
      return;
    }
    if (!dragging.moved) {
      if (Math.hypot(event.clientX - dragging.x, event.clientY - dragging.y) < LIFT_PX) {
        return;
      }
      const { header } = dragging;
      dragging = { ...dragging, moved: true };
      header.setPointerCapture?.(event.pointerId);
      chatPanels.set(move(setMode(chatPanels.layout, dragging.key, PanelMode.Overlay), dragging.key, atPointer(event)));
      lifted = { section: header.closest('section')!, at: atPointer(event), frame: 0 };
    }
    follow(atPointer(event));
    const side = sideAt(event);
    hint(side && dockHint(chatPanels.layout, dragging.key, PANEL_SIDE[side], atPointer(event), view));
  }

  function follow(at: Point) {
    if (!lifted) {
      return;
    }
    lifted.at = at;
    lifted.frame ||= requestAnimationFrame(paintLifted);
  }

  function paintLifted() {
    if (!lifted || !dragging) {
      return;
    }
    const { x, y } = rectsOf(move(chatPanels.layout, dragging.key, lifted.at), view).get(dragging.key)!;
    lifted.frame = 0;
    lifted.section.style.transform = `translate(${x}px, ${y}px)`;
  }

  function hint(next: PanelRect | null) {
    if (next?.x !== ghost?.x || next?.w !== ghost?.w) {
      ghost = next;
    }
  }

  function land() {
    if (!lifted || !dragging) {
      return;
    }
    cancelAnimationFrame(lifted.frame);
    paintLifted();
    chatPanels.set(move(chatPanels.layout, dragging.key, lifted.at));
    lifted = null;
  }

  function drop(event: PointerEvent) {
    if (!dragging) {
      return;
    }
    const { key, header } = dragging;
    const side = sideAt(event);
    land();
    if (dragging.moved && side !== null) {
      chatPanels.set(dropPanel(chatPanels.layout, dragging.key, PANEL_SIDE[side], atPointer(event)));
    }
    dragging = null;
    ghost = null;
    unlockSelect?.();
    unlockSelect = null;
    if (!header.closest('section')?.contains(document.activeElement)) {
      chatPanels.held.delete(key);
    }
  }

  function startResize(panel: Panel, edge: Edge, event: PointerEvent) {
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    chatPanels.held.add(panel.key);
    unlockSelect?.();
    unlockSelect = lockSelect();
    resizing = { key: panel.key, edge, x: event.clientX, y: event.clientY, rect: rects.get(panel.key)! };
  }

  function doResize(event: PointerEvent) {
    if (!resizing) {
      return;
    }
    const dx = event.clientX - resizing.x;
    const dy = event.clientY - resizing.y;
    chatPanels.set(resizePanel(chatPanels.layout, resizing.key, resizing.rect, resizing.edge, dx, dy, view));
  }

  function endResize(panel: Panel, event: PointerEvent) {
    if (!resizing) {
      return;
    }
    resizing = null;
    unlockSelect?.();
    unlockSelect = null;
    const section = (event.currentTarget as HTMLElement).closest('section');
    if (!section?.contains(document.activeElement)) {
      chatPanels.held.delete(panel.key);
    }
  }
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} onpointermove={drag} onpointerup={drop} onpointercancel={drop} />

<div class="panels" data-testid="chat-panels">
  {#if ghost}<div class="landing dock-hint" style:left="{ghost.x}px" style:top="{ghost.y + top}px" style:width="{ghost.w}px" style:height="{ghost.h}px" style:z-index={ChatZ.Over} data-testid="panel-landing"></div>{/if}
  {#each ordered as panel (panel.key)}
    {@const rect = rects.get(panel.key)!}
    {@const store = stores.get(panel.chat)}
    <section
      class="panel"
      class:docked={rect.docked}
      class:dragging={dragging?.key === panel.key && dragging.moved}
      class:resizing={resizing?.key === panel.key}
      style:width="{rect.w}px"
      style:height="{rect.h}px"
      style:top="{top}px"
      style:transform="translate({rect.x}px, {rect.y}px)"
      style:z-index={zOf(panel)}
      aria-label={titleOf(panel.chat)}
      data-testid="chat-panel"
      data-chat={panel.chat}
      data-mode={rect.docked ? PanelMode.Docked : PanelMode.Overlay}
      data-side={panel.side}
      transition:fade={{ duration: 160 }}
      onpointerdowncapture={() => chatPanels.set(front(chatPanels.layout, panel.key))}
      onfocusin={() => touch(panel)}
      onfocusout={(event) => leave(panel, event)}
    >
      <header role="toolbar" tabindex="-1" onpointerdown={(event) => grab(panel, event)}>
        <ChatPanelHead
          chat={panel.chat}
          tohost={shared.tohost}
          name={titleOf(panel.chat)}
          side={panel.side}
          docked={panel.mode === PanelMode.Docked}
          dockable={canDock(layout)}
          onclose={() => (chatPanels.held.delete(panel.key), chatPanels.set(close(chatPanels.layout, panel.key)))}
          ondock={() => chatPanels.set(setMode(chatPanels.layout, panel.key, PanelMode.Docked))}
          onfloat={() => chatPanels.set(setMode(chatPanels.layout, panel.key, PanelMode.Overlay))}
          onside={(side) => chatPanels.set(dropPanel(chatPanels.layout, panel.key, PANEL_SIDE[side], rects.get(panel.key)!))}
        />
      </header>
      <div class="body">
        {#if store?.chat}
          {#key panel.chat}
            <ChatFace def={defOf(panel.chat)} {store} placeProject={placeOf(panel.chat)} shared={{ ...shared, context: null, greeting: false, opening: undefined, focusTick: fresh.includes(panel.chat) ? 1 : 0, tohost: speakingFor(store, shared.tohost) as ComponentProps<typeof ChatFace>['shared']['tohost'] }} />
          {/key}
        {/if}
      </div>
      {#if !rect.docked}
        {#each EDGES as edge (edge)}
          <span class="edge {edge}" role="separator" aria-label="Resize chat" data-testid="panel-edge" data-edge={edge} style:cursor={EDGE_CURSORS[edge]} onpointerdown={(event) => startResize(panel, edge, event)} onpointermove={doResize} onpointerup={(event) => endResize(panel, event)} onpointercancel={(event) => endResize(panel, event)}></span>
        {/each}
      {/if}
    </section>
    {#if rect.docked}
      {@const edge = panel.side === PanelSide.Left ? Edge.E : Edge.W}
      {@const dividerX = panel.side === PanelSide.Left ? rect.x + rect.w - DIVIDER_INSET : rect.x - (DIVIDER_W - DIVIDER_INSET)}
      <div class="panel-divider" class:resizing={resizing?.key === panel.key} role="separator" aria-orientation="vertical" aria-label="Resize chat" data-testid="panel-divider" data-edge={edge} style:left="{dividerX}px" style:top="{rect.y + top}px" style:height="{rect.h}px" style:z-index={zOf(panel)} onpointerdown={(event) => startResize(panel, edge, event)} onpointermove={doResize} onpointerup={(event) => endResize(panel, event)} onpointercancel={(event) => endResize(panel, event)}></div>
    {/if}
  {/each}
</div>

<style>
  .panels {
    display: contents;
  }

  .landing {
    position: fixed;
    pointer-events: none;
    box-sizing: border-box;
    transition:
      left 0.18s ease,
      top 0.18s ease,
      width 0.18s ease,
      height 0.18s ease;
  }

  .panel {
    position: fixed;
    left: 0;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    overflow: hidden;
    border-radius: var(--sh-r-pane, 14px);
    background: var(--chat-surface, #141416);
    box-shadow: 0 18px 60px rgb(0 0 0 / 0.5);
    color: #fff;
    font-size: 13px;
    pointer-events: auto;
    transition:
      transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 0.2s;
    -webkit-app-region: no-drag;
  }

  .panel.docked {
    box-shadow: none;
  }

  .panel.dragging,
  .panel.resizing {
    transition: none;
    user-select: none;
  }

  .panel.dragging {
    will-change: transform;
  }

  .panel-divider {
    position: fixed;
    width: 14px;
    border-radius: 7px;
    cursor: col-resize;
    pointer-events: auto;
    touch-action: none;
    -webkit-app-region: no-drag;
  }

  .panel-divider:hover,
  .panel-divider.resizing {
    background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
  }

  .edge {
    position: absolute;
    z-index: 2;
    touch-action: none;
  }

  .edge.n,
  .edge.s {
    left: 14px;
    right: 14px;
    height: 8px;
  }

  .edge.e,
  .edge.w {
    top: 14px;
    bottom: 14px;
    width: 8px;
  }

  .edge.n {
    top: 0;
  }

  .edge.s {
    bottom: 0;
  }

  .edge.e {
    right: 0;
  }

  .edge.w {
    left: 0;
  }

  .edge.ne,
  .edge.nw,
  .edge.se,
  .edge.sw {
    width: 14px;
    height: 14px;
  }

  .edge.ne {
    top: 0;
    right: 0;
  }

  .edge.nw {
    top: 0;
    left: 0;
  }

  .edge.se {
    bottom: 0;
    right: 0;
  }

  .edge.sw {
    bottom: 0;
    left: 0;
  }

  header {
    position: relative;
    display: flex;
    flex: none;
    cursor: grab;
    touch-action: none;
  }

  .panel.dragging header {
    cursor: grabbing;
  }

  header :global([data-chat-grip]) {
    z-index: 3;
  }

  header:hover :global([data-chat-grip]),
  .panel.dragging :global([data-chat-grip]) {
    opacity: 1;
  }

  .panel.dragging :global([data-chat-grip]) {
    cursor: grabbing;
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .body > :global(.ai) {
    flex: 1;
    min-height: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    .panel {
      transition: none;
    }
  }
</style>
