<script lang="ts">
  import { Popover } from 'bits-ui';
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
    <ListChecks size={14} />
    {#if badge}<span class="checks-count" data-testid="checks-badge">{badge.text}</span>{/if}
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="review-popover checks-popover" align="end" sideOffset={8} data-testid="checks-popover">
      <ChecksPanel {findings} onfix={fix} />
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.checks-trigger) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: var(--topbar-control-h);
    min-width: var(--topbar-control-h);
    flex: none;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    cursor: pointer;
  }

  :global(.checks-trigger:hover),
  :global(.checks-trigger[data-state='open']) {
    background: var(--ui-input);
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
