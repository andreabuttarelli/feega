<script lang="ts">
  import { Popover } from 'bits-ui';
  import type { Snippet } from 'svelte';
  import History from '@lucide/svelte/icons/history';
  import { tabCount } from './tab-badge';

  let { count, open = $bindable(false), children }: { count: number; open?: boolean; children: Snippet } = $props();

  const badge = $derived(tabCount(count));
</script>

<Popover.Root bind:open>
  <Popover.Trigger class="icon changes-trigger" title="Changes" aria-label="Changes" data-testid="changes-button">
    <History size={13} />
    {#if badge}<span class="changes-count" class:pill={badge.pill} data-testid="changes-badge">{badge.text}</span>{/if}
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="review-popover changes-popover" side="top" align="end" sideOffset={8} data-testid="changes-popover">
      {@render children()}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.changes-trigger) {
    position: relative;
  }

  .changes-count {
    position: absolute;
    top: -3px;
    right: -4px;
    min-width: 12px;
    height: 12px;
    padding: 0 3px;
    box-sizing: border-box;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: 9px;
    font-weight: 600;
    line-height: 12px;
    text-align: center;
  }

  :global(.changes-popover) {
    width: 360px;
    max-height: 60vh;
    overflow: auto;
    padding: 0;
  }
</style>
