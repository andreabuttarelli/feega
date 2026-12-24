<script lang="ts">
  import type { AgentDef } from '../agents/agent-def';
  import ChatHeader from './ChatHeader.svelte';
  import type { Folder } from './who-working';
  import type { ChatState } from './ai-state.svelte';
  import type { Snippet } from 'svelte';
  import ChatFace from './ChatFace.svelte';
  import { Face as Kind, FACES, column, type FaceProps } from './chat-registry.svelte';

  type Props = FaceProps['shared'] & { def: AgentDef; store: ChatState | null; project: string; folders: Folder[]; account: string; controls?: Snippet<[Snippet]> };

  let { def, store, project, folders, account, controls, ...shared }: Props = $props();
  const keptChat = $derived(column.face === Kind.Chat || column.face === Kind.Controls);
  const Face = $derived(FACES[column.face]);
</script>

<section class="chat-column" aria-label="Chat with {def.name}" data-testid="chat-column">
  <ChatHeader {project} {folders} {account} />
  {#if keptChat}
    <div class="pane" hidden={column.face !== Kind.Chat}><ChatFace {def} {store} {shared} /></div>
  {/if}
  {#if column.face !== Kind.Chat}<Face {def} {store} {shared} {controls} />{/if}
</section>

<style>
  .chat-column {
    display: flex;
    flex-direction: column;
    grid-column: 2;
    grid-row: 1 / -1;
    min-width: 0;
    min-height: 0;
    margin: 12px 0;
    overflow: hidden;
    border-radius: 26px;
    background: var(--chat-surface);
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

  .pane > :global(.ai),
  .chat-column > :global(.ai) {
    flex: 1;
    min-height: 0;
  }
</style>
