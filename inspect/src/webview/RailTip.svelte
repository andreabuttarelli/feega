<script lang="ts">
  import { Tooltip } from 'bits-ui';
  import type { Snippet } from 'svelte';

  type Props = { label: string; shortcut?: string; detail?: string; children: Snippet };

  let { label, shortcut, detail = '', children }: Props = $props();
</script>

<Tooltip.Root>
  <Tooltip.Trigger>
    {#snippet child({ props })}
      <span {...props} class="tip-anchor">{@render children()}</span>
    {/snippet}
  </Tooltip.Trigger>
  <Tooltip.Portal>
    <Tooltip.Content class="rail-tip" side="right" sideOffset={8} data-testid="rail-tip">
      {label}{#if shortcut}<kbd>{shortcut}</kbd>{/if}{#if detail}<span class="detail" data-testid="rail-tip-detail">{detail}</span>{/if}
    </Tooltip.Content>
  </Tooltip.Portal>
</Tooltip.Root>

<style>
  .tip-anchor {
    display: inline-flex;
  }

  :global(.rail-tip) {
    z-index: 40;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-thumb, #fff);
    color: var(--ui-thumb-ink, #111);
    font-size: var(--ui-text-sm);
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
    pointer-events: none;
  }

  :global(.rail-tip .detail) {
    max-width: 200px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    opacity: 0.6;
  }

  :global(.rail-tip kbd) {
    font: inherit;
    opacity: 0.6;
  }
</style>
