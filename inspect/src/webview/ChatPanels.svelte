<script lang="ts">
  import { onDestroy, untrack, type ComponentProps } from 'svelte';
  import { fade } from 'svelte/transition';
  import X from '@lucide/svelte/icons/x';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PictureInPicture2 from '@lucide/svelte/icons/picture-in-picture-2';
  import { ToHost, type ChatRow } from '../messages';
  import { QUICK_ASK_SLUG, type AgentDef } from '../agents/agent-def';
  import ChatFace from './ChatFace.svelte';
  import { markSideChat } from './side-chat';
  import ChatGrip from './ChatGrip.svelte';
  import { dropSide } from './chat-drop';
  import { ChatSide } from '../view-places';
  import { chatDock } from './float-bar.svelte';
  import { nameOf } from './chat-face';
  import PersonaAvatar from './PersonaAvatar.svelte';
  import type { FaceProps } from './chat-registry.svelte';
  import { chatState, forget, type ChatState } from './ai-state.svelte';
  import { openIn, speakingFor } from './chat-actions';
  import { PanelMode, PanelSide, RAIL_PX, canDock, close, dockedInsets, faceSeed, forgetChat, front, move, rectsOf, setMode, setSide, type Panel, type PanelRect, type Viewport, dropPanel, type Point } from './chat-panels';
  import { chatPanels } from './chat-panels-state.svelte';

  type Props = { shared: FaceProps['shared']; defs: AgentDef[]; fallback: AgentDef; chats: ChatRow[]; listed: boolean; main: string | null };

  let { shared, defs, fallback, chats, listed, main }: Props = $props();

  const HEAD_FACE_PX = 20;
  const PANEL_SIDE = { [ChatSide.Left]: PanelSide.Left, [ChatSide.Right]: PanelSide.Right };
  markSideChat();

  let width = $state(0);
  let height = $state(0);
  let column = $state({ x: 0, w: 0, side: PanelSide.Left });
  let dragging = $state<{ key: number; dx: number; dy: number; fromGrip: boolean } | null>(null);
  let ghost = $state<PanelRect | null>(null);
  let stores = $state.raw(new Map<string, ChatState>());

  const view = $derived<Viewport>({ w: width, h: height, main: column });
  const layout = $derived(chatPanels.layout);
  const rects = $derived(rectsOf(layout, view));
  const ordered = $derived([...layout.panels].sort((a, b) => a.key - b.key));

  function measure() {
    const found = document.querySelector('[data-testid="chat-column"]');
    if (!found) {
      return;
    }
    const box = found.closest('.chat-shell.floating') ? { left: RAIL_PX, width: 0 } : found.getBoundingClientRect();
    const side = box.left + box.width / 2 > width / 2 ? PanelSide.Right : PanelSide.Left;
    const next = { x: box.left, w: box.width, side };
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
    found && watcher.observe(found);
    untrack(measure);

    return () => watcher.disconnect();
  });

  $effect(() => {
    chatPanels.inset(dockedInsets(layout, view));
  });

  function release(chat: string, store: ChatState) {
    if (chat !== main) {
      shared.tohost({ kind: ToHost.AiRelease, chat });
    }
    forget(store);
  }

  $effect(() => {
    const wanted = layout.panels.map((one) => one.chat);
    if (!listed) {
      return;
    }
    untrack(() => {
      const gone = wanted.filter((chat) => !chats.some((one) => one.id === chat));
      if (gone.length > 0) {
        chatPanels.set(gone.reduce(forgetChat, layout));
        return;
      }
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
    stores.forEach((store, chat) => release(chat, store));
    chatPanels.inset({ left: 0, right: 0 });
  });

  const defOf = (chat: string): AgentDef => defs.find((def) => def.slug === (chats.find((one) => one.id === chat)?.slug ?? QUICK_ASK_SLUG)) ?? fallback;

  const titleOf = (chat: string): string => nameOf(chats, chat);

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
    const fromGrip = target.closest('[data-chat-grip]') !== null;
    if (!fromGrip && (rect.docked || target.closest('button'))) {
      return;
    }
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    chatPanels.held.add(panel.key);
    dragging = { key: panel.key, dx: event.clientX - rect.x, dy: event.clientY - rect.y, fromGrip };
  }

  const atPointer = (event: PointerEvent): Point => ({ x: event.clientX - dragging!.dx, y: event.clientY - dragging!.dy });

  const sideAt = (event: PointerEvent): ChatSide | null => (dragging?.fromGrip ? dropSide(event.clientX, { x: 0, w: width }) : null);

  function drag(event: PointerEvent) {
    if (!dragging) {
      return;
    }
    chatPanels.set(move(setMode(chatPanels.layout, dragging.key, PanelMode.Overlay), dragging.key, atPointer(event)));
    const side = sideAt(event);
    ghost = rectsOf(dropPanel(chatPanels.layout, dragging.key, side && PANEL_SIDE[side], atPointer(event)), view).get(dragging.key)!;
  }

  function drop(panel: Panel, event: PointerEvent) {
    const side = sideAt(event);
    if (dragging && side !== null) {
      chatPanels.set(dropPanel(chatPanels.layout, dragging.key, PANEL_SIDE[side], atPointer(event)));
    }
    dragging = null;
    ghost = null;
    if (!(event.currentTarget as HTMLElement).closest('section')!.contains(document.activeElement)) {
      chatPanels.held.delete(panel.key);
    }
  }
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

<div class="panels" data-testid="chat-panels">
  {#if ghost}<div class="landing" style:left="{ghost.x}px" style:top="{ghost.y}px" style:width="{ghost.w}px" style:height="{ghost.h}px" data-testid="panel-landing" data-docked={ghost.docked}></div>{/if}
  {#each ordered as panel (panel.key)}
    {@const rect = rects.get(panel.key)!}
    {@const store = stores.get(panel.chat)}
    <section
      class="panel"
      class:docked={rect.docked}
      class:dragging={dragging?.key === panel.key}
      style:width="{rect.w}px"
      style:height="{rect.h}px"
      style:transform="translate({rect.x}px, {rect.y}px)"
      style:z-index={layout.panels.indexOf(panel) + 1}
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
      <header role="toolbar" tabindex="-1" onpointerdown={(event) => grab(panel, event)} onpointermove={drag} onpointerup={(event) => drop(panel, event)} onpointercancel={(event) => drop(panel, event)}>
        <PersonaAvatar seed={faceSeed(panel.chat)} size={HEAD_FACE_PX} />
        <span class="title">{titleOf(panel.chat)}</span>
        <ChatGrip onside={(side) => chatPanels.set(dropPanel(chatPanels.layout, panel.key, PANEL_SIDE[side], rects.get(panel.key)!))} />
        {#if panel.mode === PanelMode.Docked}
          <button type="button" aria-label="Float over the page" data-testid="panel-float" onclick={() => chatPanels.set(setMode(chatPanels.layout, panel.key, PanelMode.Overlay))}><PictureInPicture2 size={14} /></button>
        {:else}
          <button type="button" aria-label="Dock as a column" data-testid="panel-dock" disabled={!canDock(layout)} title={canDock(layout) ? 'Dock' : 'Two chats are docked already'} onclick={() => chatPanels.set(setMode(chatPanels.layout, panel.key, PanelMode.Docked))}><PanelLeft size={14} /></button>
        {/if}
        <button type="button" aria-label="Close panel" data-testid="panel-close" onclick={() => (chatPanels.held.delete(panel.key), chatPanels.set(close(chatPanels.layout, panel.key)))}><X size={14} /></button>
      </header>
      <div class="body">
        {#if store?.chat}
          {#key panel.chat}
            <ChatFace def={defOf(panel.chat)} {store} shared={{ ...shared, context: null, greeting: false, tohost: speakingFor(store, shared.tohost) as ComponentProps<typeof ChatFace>['shared']['tohost'] }} />
          {/key}
        {/if}
      </div>
    </section>
  {/each}
</div>

<style>
  .panels {
    position: fixed;
    inset: 0;
    z-index: 43;
    pointer-events: none;
    isolation: isolate;
  }

  .landing {
    position: absolute;
    z-index: 100;
    box-sizing: border-box;
    border: 2px solid #ff5100;
    border-radius: var(--sh-r-pane, 14px);
    background: rgba(255, 81, 0, 0.12);
    transition:
      left 0.18s ease,
      top 0.18s ease,
      width 0.18s ease,
      height 0.18s ease;
  }

  .panel {
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: var(--sh-r-pane, 14px);
    background: var(--chat-surface, #141416);
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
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

  .panel.dragging {
    transition: none;
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    gap: 2px;
    padding: 6px 6px 2px 12px;
    column-gap: 4px;
    cursor: grab;
    touch-action: none;
  }

  .docked header {
    cursor: default;
  }

  .title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: #fff;
    cursor: pointer;
  }

  button:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  button:disabled {
    opacity: 0.35;
    cursor: default;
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
