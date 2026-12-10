<script lang="ts">
  import type { RuntimeBadge } from './runtime-badge';

  let { badge }: { badge: RuntimeBadge } = $props();

  const TIP_GAP_PX = 6;

  let anchor: HTMLElement | undefined = $state();
  let tip: HTMLElement | undefined = $state();

  function show() {
    if (!anchor || !tip) {
      return;
    }
    const rect = anchor.getBoundingClientRect();
    tip.showPopover();
    tip.style.left = `${Math.max(TIP_GAP_PX, Math.min(rect.left, window.innerWidth - tip.offsetWidth - TIP_GAP_PX))}px`;
    tip.style.top = `${rect.top - tip.offsetHeight - TIP_GAP_PX}px`;
  }

  function hide() {
    tip?.hidePopover();
  }
</script>

<span class="badge" bind:this={anchor} style={`--dot:${badge.colour}`} role="status" aria-label={badge.tip} data-testid="runtime-badge" onmouseenter={show} onmouseleave={hide}>
  <span class="dot"></span>{badge.label}
</span>
<span class="tip" popover="manual" bind:this={tip} data-testid="runtime-tip">{badge.tip}</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 var(--ui-space-2);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 500;
    white-space: nowrap;
    cursor: default;
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    background: var(--dot);
  }

  .tip {
    position: fixed;
    inset: auto;
    margin: 0;
    border: 0;
    padding: 4px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-text);
    color: var(--ui-panel);
    font-size: var(--ui-text-xs);
    font-weight: 500;
    white-space: nowrap;
    pointer-events: none;
  }
</style>
