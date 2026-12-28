<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import type { LogoPlace } from './logo-menu';
  import ChatHeader from './ChatHeader.svelte';
  import type { Folder } from './who-working';
  import type { ChatState } from './ai-state.svelte';
  import ChatFace from './ChatFace.svelte';
  import { Face as Kind, FACES, column, type FaceProps } from './chat-registry.svelte';
  import SwipesOverlay from './swipes/SwipesOverlay.svelte';
  import ChatStrip from './ChatStrip.svelte';
  import AllChats from './AllChats.svelte';
  import ChatPanels from './ChatPanels.svelte';
  import { ai } from './ai-state.svelte';
  import { freshIn, openIn } from './chat-actions';
  import { front, remember } from './chat-panels';
  import { chatPanels } from './chat-panels-state.svelte';
  import { chatFaces } from './chat-faces.svelte';
  import { untrack } from 'svelte';

  const OVERLAY_GAP_PX = 12;

  type Props = FaceProps['shared'] & { def: AgentDef; store: ChatState | null; project: string; folders: Folder[]; scroll?: number | null; logo?: Snippet<[LogoPlace]>; controls?: Snippet<[Snippet]>; comments?: Snippet; branch?: Snippet; apps?: Snippet; update?: Snippet; oncloseface?: () => void; sheet?: boolean; panels?: boolean; defs?: AgentDef[] };

  let { def, store, project, folders, scroll = null, logo, controls, comments, branch, apps, update, oncloseface, sheet = false, panels = false, defs = [], ...shared }: Props = $props();
  const Face = $derived(FACES[column.face]);
  const raised = $derived(sheet && column.face === Kind.Controls);
  let columnH = $state(0);
  let headH = $state(0);
  let pane = $state<HTMLElement | null>(null);

  onMount(() => {
    scroll !== null && pane?.querySelector('[data-chat-scroller]')?.scrollTo(0, scroll);
  });

  let allOpen = $state(false);
  const current = $derived(store?.chat ?? null);

  $effect(() => {
    const chat = current;
    chat && untrack(() => chatPanels.set(remember(chatPanels.layout, chat)));
  });

  $effect.pre(() => chatFaces.hear(ai.chats));

  function pickChat(chat: string) {
    const shown = chatPanels.layout.panels.find((one) => one.chat === chat);
    if (shown) {
      chatPanels.set(front(chatPanels.layout, shown.key));
      return;
    }
    store && openIn(store, shared.tohost, chat);
  }

  const room = $derived(Math.max(columnH - headH - OVERLAY_GAP_PX, 0));
</script>

<section class="chat-column" aria-label="Chat with {def.name}" data-testid="chat-column" bind:clientHeight={columnH}>
  <div class="head-slot" bind:clientHeight={headH}><ChatHeader {project} {folders} {logo} {branch} {apps} {update} onchats={panels && column.face === Kind.Chat ? () => (allOpen = true) : undefined} /></div>
  {#if panels && column.face === Kind.Chat}<ChatStrip chats={ai.chats} {current} onpick={pickChat} />{/if}
  <SwipesOverlay {def} {store} {shared} {room} />
  <div class="pane" bind:this={pane} hidden={column.face !== Kind.Chat && !raised}><ChatFace {def} {store} {shared} /></div>
  {#if raised}<div class="overlay" style:--head-h="{headH}px"><Face {def} {store} {shared} {controls} /></div>
  {:else if column.face !== Kind.Chat}<Face {def} {store} {shared} {controls} {comments} {oncloseface} />{/if}
  {#if panels && allOpen}<AllChats chats={ai.chats} {current} agent={store?.agent ?? null} onpick={pickChat} onnew={() => store && freshIn(store, shared.tohost, def)} onclose={() => (allOpen = false)} tohost={shared.tohost} />{/if}
</section>
{#if panels}<ChatPanels {shared} {defs} fallback={def} chats={ai.chats} listed={ai.listed} main={current} />{/if}

<style>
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
