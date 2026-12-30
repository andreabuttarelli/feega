<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { Popover } from 'bits-ui';
  import type { AgentDef } from '../agents/agent-def';
  import type { LogoPlace } from './logo-menu';
  import ChatHeader from './ChatHeader.svelte';
  import ChatPanelHead from './ChatPanelHead.svelte';
  import { HeadKind } from './head-kind';
  import { nameOf } from './chat-face';
  import MainChatExtras from './MainChatExtras.svelte';
  import { chatDock } from './float-bar.svelte';
  import { PanelSide } from './chat-panels';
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
  import { freshIn, openIn } from './chat-actions';
  import { openChats } from './open-chats.svelte';
  import { chatFaces } from './chat-faces.svelte';

  const OVERLAY_GAP_PX = 12;

  type Props = FaceProps['shared'] & { def: AgentDef; store: ChatState | null; project: string; folders: Folder[]; scroll?: number | null; logo?: Snippet<[LogoPlace]>; phone?: Snippet; controls?: Snippet<[Snippet]>; comments?: Snippet; branch?: Snippet; apps?: Snippet; update?: Snippet; oncloseface?: () => void; sheet?: boolean; panels?: boolean; defs?: AgentDef[]; barred?: boolean; floating?: boolean; onfloat?: () => void; allOpen?: boolean; allAnchor?: HTMLElement | null };

  let { def, store, project, folders, scroll = null, logo, phone, controls, comments, branch, apps, update, oncloseface, sheet = false, panels = false, defs = [], barred = false, floating = false, onfloat = () => undefined, allOpen = $bindable(false), allAnchor = null, ...shared }: Props = $props();
  const Face = $derived(FACES[column.face]);
  const raised = $derived(sheet && column.face === Kind.Controls);
  let columnH = $state(0);
  let headH = $state(0);
  let pane = $state<HTMLElement | null>(null);

  onMount(() => {
    scroll !== null && pane?.querySelector('[data-chat-scroller]')?.scrollTo(0, scroll);
  });

  onMount(() => (panels ? openChats.hold(() => [{ chat: store?.chat, front: () => showFace(Kind.Chat) }]) : undefined));

  const current = $derived(store?.chat ?? null);
  const chatName = $derived(current ? nameOf(ai.chats, current) || def.name : def.name);
  const side = $derived(chatDock.side === ChatSide.Left ? PanelSide.Left : PanelSide.Right);

  $effect.pre(() => chatFaces.hear(ai.chats));

  function pickChat(chat: string) {
    store && !openChats.bring(chat, current) && openIn(store, shared.tohost, chat);
  }

  function keepAnchor(event: Event) {
    allAnchor?.contains(event.target as Node) && event.preventDefault();
  }

  const room = $derived(Math.max(columnH - headH - OVERLAY_GAP_PX, 0));
</script>

{#snippet allChats()}
  <AllChats chats={ai.chats} {current} agent={store?.agent ?? null} onpick={pickChat} onnew={() => store && freshIn(store, shared.tohost, def)} onclose={() => (allOpen = false)} tohost={shared.tohost} />
{/snippet}

<section class="chat-column" aria-label="Chat with {def.name}" data-testid="chat-column" bind:clientHeight={columnH}>
  <div class="head-slot" bind:clientHeight={headH}>
    {#if barred}
      <ChatPanelHead kind={HeadKind.Main} chat={current} tohost={shared.tohost} name={chatName} {side} docked={!floating} dockable ondock={onfloat} {onfloat} onside={chatDock.onside}>
        {#snippet extras()}<MainChatExtras {folders} {update} />{/snippet}
      </ChatPanelHead>
    {:else}
      <ChatHeader {project} {folders} {logo} {phone} {branch} {apps} {update} activity={activityOf(ai.chats, current)} onchats={panels && column.face === Kind.Chat ? () => (allOpen = true) : undefined} />
    {/if}
  </div>
  <SwipesOverlay {def} {store} {shared} {room} />
  <div class="pane" bind:this={pane} hidden={column.face !== Kind.Chat && !raised}><ChatFace {def} {store} {shared} /></div>
  {#if raised}<div class="overlay" style:--head-h="{headH}px"><Face {def} {store} {shared} {controls} /></div>
  {:else if column.face !== Kind.Chat}<Face {def} {store} {shared} {controls} {comments} {oncloseface} />{/if}
  {#if panels && barred}
    <Popover.Root bind:open={allOpen}>
      <Popover.Portal>
        <Popover.Content class="review-popover chats-popover" customAnchor={allAnchor} align="start" sideOffset={6} onInteractOutside={keepAnchor}>{@render allChats()}</Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  {:else if panels && allOpen}{@render allChats()}{/if}
</section>
{#if panels}<ChatPanels {shared} {defs} fallback={def} chats={ai.chats} listed={ai.listed} main={current} />{/if}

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

  .overlay {
    position: absolute;
    z-index: 8;
    inset: 0;
    display: flex;
    pointer-events: none;
  }

  .overlay > :global(.face) {
    position: relative;
    flex: 1;
  }

  .pane[hidden] {
    display: none;
  }
</style>
