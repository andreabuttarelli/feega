<script lang="ts">
  import { Popover } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import { Fix, worstSeverity, type Finding } from '../audit';
  import ChecksPanel from './ChecksPanel.svelte';
  import { tabCount } from './tab-badge';

  const NO_SEVERITY = 'none';

  let { findings, onfix, onshow }: { findings: Finding[]; onfix: (fix: Fix) => void; onshow: () => void } = $props();

  let open = $state(false);

  const badge = $derived(tabCount(findings.length));
  const severity = $derived(worstSeverity(findings) ?? NO_SEVERITY);

  function fix(chosen: Fix) {
    open = false;
    onfix(chosen);
  }
</script>

<Popover.Root bind:open onOpenChange={(next) => next && onshow()}>
  <Popover.Trigger class="checks-trigger" title="Page checks" aria-label="Page checks" data-severity={severity} data-testid="checks-button">
    {#if badge}
      <ListChecks size={12} /><span class="checks-count" data-testid="checks-badge">{badge.text}</span>
    {:else}
      <Check size={12} />
    {/if}
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="review-popover checks-popover" align="start" sideOffset={10} data-testid="checks-popover">
      <ChecksPanel {findings} onfix={fix} />
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.checks-trigger) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    height: 20px;
    min-width: 20px;
    flex: none;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: transparent;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    cursor: pointer;
  }

  :global(.checks-trigger:hover),
  :global(.checks-trigger[data-state='open']) {
    background: var(--ui-hover, rgba(127, 127, 127, 0.18));
    color: var(--ui-text);
  }

  :global(.checks-trigger[data-severity='error']),
  :global(.checks-trigger[data-severity='warning']) {
    color: var(--ui-orange);
  }

  :global(.checks-trigger[data-severity='suggestion']) {
    color: var(--ui-accent);
  }

  :global(.checks-popover) {
    width: 320px;
    padding: 0;
  }
</style>
