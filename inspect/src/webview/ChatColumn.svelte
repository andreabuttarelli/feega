<script lang="ts">
  import type { AgentDef } from '../agents/agent-def';
  import ChatHeader from './ChatHeader.svelte';
  import type { Folder } from './who-working';
  import type { ChatState } from './ai-state.svelte';
  import { FACES, column, type FaceProps } from './chat-registry.svelte';

  type Props = FaceProps['shared'] & { def: AgentDef; store: ChatState | null; project: string; folders: Folder[]; account: string };

  let { def, store, project, folders, account, ...shared }: Props = $props();
  const Face = $derived(FACES[column.face]);
</script>

<section class="chat-column" aria-label="Chat with {def.name}" data-testid="chat-column">
  <ChatHeader {project} {folders} {account} />
  <Face {def} {store} {shared} />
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

  .chat-column > :global(.ai) {
    flex: 1;
    min-height: 0;
  }
</style>
