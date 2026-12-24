<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import ChatHeader from './ChatHeader.svelte';
  import type { Folder } from './who-working';
  import AiPanel from './AiPanel.svelte';
  import type { ChatState } from './ai-state.svelte';

  type Shared = Pick<ComponentProps<typeof AiPanel>, 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect' | 'opening' | 'greeting' | 'offer'>;
  type Props = Shared & { def: AgentDef; store: ChatState | null; project: string; folders: Folder[]; account: string };

  let { def, store, project, folders, account, ...shared }: Props = $props();
</script>

<section class="chat-column" aria-label="Chat with {def.name}" data-testid="chat-column">
  <ChatHeader {project} {folders} {account} />
  {#if store}
    <AiPanel phone {store} title={def.name} role={def.role} seed={def.slug} slug={def.slug} {...shared} />
  {/if}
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
