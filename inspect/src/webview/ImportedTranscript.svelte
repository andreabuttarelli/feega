<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { ItemKind, type Item } from '../host/ai/transcript';

  type Props = { items: Item[] };

  let { items }: Props = $props();

  const messages = $derived(items.filter((item) => item.kind === ItemKind.User || item.kind === ItemKind.Agent));
</script>

{#if items.length}
  <details class="imported" data-testid="ai-imported">
    <summary><ChevronRight class="caret" size={12} />Imported conversation, {messages.length} {messages.length === 1 ? 'message' : 'messages'}</summary>
    <div class="turns">
      {#each items as item, at (at)}
        {#if item.kind === ItemKind.User}
          <p class="turn user"><span class="who">You</span>{item.text}</p>
        {:else if item.kind === ItemKind.Agent}
          <p class="turn"><span class="who">Assistant</span>{item.text}</p>
        {:else if item.kind === ItemKind.Tool}
          <p class="turn tool">{item.tool.title}</p>
        {/if}
      {/each}
    </div>
  </details>
{/if}

<style>
  .imported {
    margin: 0 0 8px;
    border: 1px solid var(--ui-border, rgb(255 255 255 / 0.08));
    border-radius: var(--ui-radius-md, 8px);
    color: var(--ui-text-2);
    font-size: 12px;
  }

  summary {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    cursor: pointer;
    list-style: none;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  details[open] :global(.caret) {
    transform: rotate(90deg);
  }

  .turns {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 260px;
    padding: 0 10px 10px;
    overflow-y: auto;
  }

  .turn {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .who {
    display: block;
    margin-bottom: 2px;
    color: var(--ui-text);
    font-weight: 600;
  }

  .tool {
    font-style: italic;
  }
</style>
