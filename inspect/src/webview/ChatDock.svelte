<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import AgentOverlay from './AgentOverlay.svelte';
  import type { ChatState } from './ai-state.svelte';

  type Column = { slug: string; def: AgentDef | null; store: ChatState };
  type Shared = Pick<ComponentProps<typeof AgentOverlay>, 'context' | 'focusTick' | 'tohost' | 'capture' | 'onconnect' | 'onsave' | 'onremove'>;
  type Props = Shared & { columns: Column[]; focus: string | null; width: number; onwidth: (px: number) => void; onunpin: () => void; onclose: (slug: string) => void };

  let { columns, focus, width, onwidth, onunpin, onclose, ...shared }: Props = $props();
</script>

<div class="dock" data-testid="chat-dock">
  {#each columns as column (column.slug)}
    <AgentOverlay {...shared} def={column.def} store={column.store} focused={column.slug === focus} pinned {width} {onwidth} onpin={onunpin} onclose={() => onclose(column.slug)} />
  {/each}
</div>

<style>
  .dock {
    display: flex;
    flex: none;
    height: 100%;
  }
</style>
