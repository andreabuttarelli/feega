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

  const OVERLAY_GAP_PX = 12;

  type Props = FaceProps['shared'] & { def: AgentDef; store: ChatState | null; project: string; folders: Folder[]; account: string; scroll?: number | null; logo?: Snippet<[LogoPlace]>; controls?: Snippet<[Snippet]> };

  let { def, store, project, folders, account, scroll = null, logo, controls, ...shared }: Props = $props();
  const keptChat = $derived(column.face === Kind.Chat || column.face === Kind.Controls);
  const Face = $derived(FACES[column.face]);
  let columnH = $state(0);
  let headH = $state(0);
  let pane = $state<HTMLElement | null>(null);

  onMount(() => {
    scroll !== null && pane?.querySelector('[data-chat-scroller]')?.scrollTo(0, scroll);
  });

  const room = $derived(Math.max(columnH - headH - OVERLAY_GAP_PX, 0));
</script>

<section class="chat-column" aria-label="Chat with {def.name}" data-testid="chat-column" bind:clientHeight={columnH}>
  <div class="head-slot" bind:clientHeight={headH}><ChatHeader {project} {folders} {account} {logo} /></div>
  <SwipesOverlay {def} {store} {shared} {room} />
  {#if keptChat}
    <div class="pane" bind:this={pane} hidden={column.face !== Kind.Chat}><ChatFace {def} {store} {shared} /></div>
  {/if}
  {#if column.face !== Kind.Chat}<Face {def} {store} {shared} {controls} />{/if}
</section>

<style>
  .chat-column {
    display: flex;
    flex-direction: column;
    grid-column: 1;
    grid-row: 1 / -1;
    min-width: 0;
    min-height: 0;
    margin: 12px 0;
    overflow: hidden;
    border-radius: 26px;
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
