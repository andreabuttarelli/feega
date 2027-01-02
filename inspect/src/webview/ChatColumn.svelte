<script lang="ts">
  import { onMount, untrack, type Snippet } from 'svelte';
  import { Popover } from 'bits-ui';
  import { ToHost } from '../messages';
  import { isFarId } from './far-chat';
  import type { AgentDef } from '../agents/agent-def';
  import type { LogoPlace } from './logo-menu';
  import ChatHeader from './ChatHeader.svelte';
  import ChatPanelHead from './ChatPanelHead.svelte';
  import { HeadKind } from './head-kind';
  import { nameOf, shownDefName } from './chat-face';
  import MainChatExtras from './MainChatExtras.svelte';
  import { chatDock } from './float-bar.svelte';
  import { EMPTY_PANELS, PanelSide, openBeside } from './chat-panels';
  import { ChatSide } from '../view-places';
  import type { Folder } from './who-working';
  import type { ChatState } from './ai-state.svelte';
  import ChatFace from './ChatFace.svelte';
  import { Face as Kind, FACES, column, showFace, type FaceProps } from './chat-registry.svelte';
  import SwipesOverlay from './swipes/SwipesOverlay.svelte';
  import { activityOf } from './chats-dot';
  import AllChats from './AllChats.svelte';
  import ChatPanels from './ChatPanels.svelte';
  import { ai } from './ai-state.svelte';
  import { freshBeside, freshIn, openIn } from './chat-actions';
  import { QUICK_ASK_SLUG } from '../agents/agent-def';
  import { joinGroup } from './chat-rail.svelte';
  import { openChats } from './open-chats.svelte';
  import { chatFaces } from './chat-faces.svelte';
  import { chatPanels } from './chat-panels-state.svelte';

  const OVERLAY_GAP_PX = 12;

  type Props = FaceProps['shared'] & { def: AgentDef; store: ChatState | null; project: string; folders: Folder[]; scroll?: number | null; logo?: Snippet<[LogoPlace]>; controls?: Snippet<[Snippet]>; comments?: Snippet; branch?: Snippet; apps?: Snippet; update?: Snippet; oncloseface?: () => void; sheet?: boolean; panels?: boolean; defs?: AgentDef[]; barred?: boolean; floating?: boolean; alone?: boolean; onfloat?: () => void; allOpen?: boolean; allAnchor?: HTMLElement | null; atHome?: boolean; phone?: boolean };

  let { def, store, project, folders, scroll = null, logo, controls, comments, branch, apps, update, oncloseface, sheet = false, panels = false, defs = [], barred = false, floating = false, alone = false, onfloat = () => undefined, allOpen = $bindable(false), allAnchor = null, atHome = false, phone = false, ...shared }: Props = $props();
  const Face = $derived(FACES[column.face]);
  const inChat = $derived(column.face === Kind.Chat || (sheet && column.face === Kind.Controls));
  let columnH = $state(0);
  let headH = $state(0);
  let pane = $state<HTMLElement | null>(null);

  onMount(() => {
    scroll !== null && pane?.querySelector('[data-chat-scroller]')?.scrollTo(0, scroll);
  });

  onMount(() => (panels ? openChats.hold(() => [{ chat: store?.chat, front: () => showFace(Kind.Chat) }]) : undefined));

  const current = $derived(store?.chat ?? null);
  let shownMain: string | null = null;

  $effect(() => {
    const now = current;
    const before = untrack(() => shownMain);
    if (before === now) {
      return;
    }
    shownMain = now;
    if (!before || !isFarId(before)) {
      return;
    }
    if (chatPanels.layout.panels.some((panel) => panel.chat === before)) {
      return;
    }
    shared.tohost({ kind: ToHost.AiRelease, chat: before });
  });

  const chatName = $derived((current && nameOf(ai.chats, current)) || shownDefName(def));
  const side = $derived(chatDock.side === ChatSide.Left ? PanelSide.Left : PanelSide.Right);
  const forwarded = $derived(panels ? { ...shared, onnew: newChat } : shared);
  let born = $state<string[]>([]);
  let fresh = $state<string[]>([]);

  $effect.pre(() => chatFaces.hear(ai.chats));

  $effect(() => {
    const ready = born.filter((id) => ai.chats.some((one) => one.id === id));
    if (ready.length === 0) {
      return;
    }
    untrack(() => {
      born = born.filter((id) => !ready.includes(id));
      chatPanels.set(ready.reduce((layout, id) => openBeside(layout, id, side), chatPanels.layout));
    });
  });

  export function newChat() {
    if (!panels || !store || !store.chat || store.items.length === 0) {
      store && freshIn(store, shared.tohost, def);
      return;
    }
    startBeside(def, store.agent ?? def.provider);
  }

  export function addChat(chat: string) {
    if (!panels || !store) {
      return;
    }
    const row = ai.chats.find((one) => one.id === chat);
    const from = defs.find((one) => one.slug === (row?.slug ?? QUICK_ASK_SLUG)) ?? def;
    const preferred = row?.agent ?? store.agent ?? from.provider;
    if (!openChats.scene().includes(chat)) {
      chatPanels.held.clear();
      chatPanels.set(EMPTY_PANELS);
      openIn(store, shared.tohost, chat);
    }
    showFace(Kind.Chat);
    startBeside(from, preferred, chat);
  }

  function startBeside(from: AgentDef, preferred: string, mate: string | null = null) {
    freshBeside(shared.tohost, from, preferred, (chat) => {
      joinGroup(chat, mate);
      born = [...born, chat];
      fresh = [...fresh, chat];
    });
  }

  function pickChat(chat: string) {
    store && !openChats.bring(chat, current) && openIn(store, shared.tohost, chat);
  }

  function keepAnchor(event: Event) {
    allAnchor?.contains(event.target as Node) && event.preventDefault();
  }

  const room = $derived(Math.max(columnH - headH - OVERLAY_GAP_PX, 0));
</script>

{#snippet allChats()}
  <AllChats chats={ai.chats} {current} agent={store?.agent ?? null} onpick={pickChat} onnew={newChat} onclose={() => (allOpen = false)} tohost={shared.tohost} />
{/snippet}

<section class="chat-column" aria-label="Chat with {chatName}" data-testid="chat-column" bind:clientHeight={columnH}>
  <div class="head-slot" bind:clientHeight={headH}>
    {#if barred}
      <ChatPanelHead kind={HeadKind.Main} chat={current} tohost={shared.tohost} name={chatName} {side} docked={!floating} dockable {alone} ondock={onfloat} {onfloat} onside={chatDock.onside}>
        {#snippet extras()}<MainChatExtras {folders} {update} />{/snippet}
      </ChatPanelHead>
    {:else}
      <ChatHeader {project} {folders} {logo} {branch} {apps} {update} activity={activityOf(ai.chats, current)} onchats={panels && inChat ? () => (allOpen = true) : undefined} />
    {/if}
  </div>
  <SwipesOverlay {def} {store} {shared} {room} />
  <div class="pane" bind:this={pane} hidden={!inChat}><ChatFace {def} {store} shared={forwarded} placeProject={atHome ? undefined : project} placeMain={!phone} placeAtHome={atHome} /></div>
  {#if !inChat}<Face {def} {store} {shared} {controls} {comments} {oncloseface} />{/if}
  {#if panels && barred}
    <Popover.Root bind:open={allOpen}>
      <Popover.Portal>
        <Popover.Content class="review-popover chats-popover" customAnchor={allAnchor} align="start" sideOffset={6} onInteractOutside={keepAnchor}>{@render allChats()}</Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  {:else if panels && allOpen}{@render allChats()}{/if}
</section>
{#if panels}<ChatPanels {shared} {fresh} {defs} fallback={def} chats={ai.chats} listed={ai.listed} main={current} />{/if}

<style>
  :global(.review-popover.chats-popover > .all-chats) {
    position: static;
    flex: 0 1 auto;
    min-height: 0;
  }

  :global(body .review-popover.chats-popover[data-state]) {
    box-sizing: border-box;
    width: 320px;
    max-height: min(520px, 70vh);
    position: relative;
    z-index: 90;
    gap: 0;
    padding: 0;
    overflow: hidden;
  }

  .chat-column {
    position: relative;
    display: flex;
    flex-direction: column;
    grid-column: 1;
    grid-row: 1 / -1;
    min-width: 0;
    min-height: 0;
    margin: var(--sh-gap) 0 var(--sh-gap) var(--rail-gap);
    overflow: hidden;
    border-radius: var(--sh-r-pane);
    background: var(--chat-surface);
  }

  .chat-column > :global(.ai),
  .pane > :global(.ai) {
    flex: 1;
    min-height: 0;
  }

  .pane {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .pane[hidden] {
    display: none;
  }
</style>
