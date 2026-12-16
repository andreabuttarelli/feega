<script lang="ts">
  import { Tooltip } from 'bits-ui';
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import { TIP_AUTO_HIDE_MS, TIP_FADE_PX, TIP_MAX_LINES, TIP_MAX_WIDTH_PX } from './rail-tip';

  type Props = { label: string; shortcut?: string; detail?: string; side?: 'right' | 'bottom'; children: Snippet };

  let { label, shortcut, detail = '', side = 'right', children }: Props = $props();

  let open = $state(false);
  let hovered = $state(false);

  $effect(() => {
    if (!open || !detail || hovered) {
      return;
    }

    const timer = setTimeout(() => (open = false), TIP_AUTO_HIDE_MS);

    return () => clearTimeout(timer);
  });

  $effect(() => {
    if (!open) {
      hovered = false;
    }
  });
</script>

<Tooltip.Root bind:open>
  <Tooltip.Trigger>
    {#snippet child({ props })}
      <span {...props} class="tip-anchor">{@render children()}</span>
    {/snippet}
  </Tooltip.Trigger>
  <Tooltip.Portal>
    <Tooltip.Content class={detail ? "rail-tip preview" : "rail-tip"} {side} sideOffset={8} data-testid="rail-tip" style={`--tip-max-width: ${TIP_MAX_WIDTH_PX}px; --tip-lines: ${TIP_MAX_LINES}; --tip-fade: ${TIP_FADE_PX}px`} onpointerenter={() => (hovered = true)} onpointerleave={() => (hovered = false)}>
      {label}{#if shortcut}<kbd>{shortcut}</kbd>{/if}{#if detail}<span class="detail clamped" data-testid="rail-tip-detail">{detail}</span>{#if hovered}<button type="button" class="close" aria-label="Dismiss" data-testid="rail-tip-close" onclick={() => (open = false)}><X size={12} /></button>{/if}{/if}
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

  :global(.rail-tip.preview) {
    position: relative;
    align-items: flex-start;
    box-sizing: border-box;
    max-width: var(--tip-max-width);
    pointer-events: auto;
  }

  :global(.rail-tip .detail) {
    opacity: 0.6;
  }

  :global(.rail-tip .detail.clamped) {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--tip-lines);
    line-clamp: var(--tip-lines);
    overflow: hidden;
    overflow-wrap: anywhere;
    -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - var(--tip-fade)), transparent);
    mask-image: linear-gradient(to bottom, #000 calc(100% - var(--tip-fade)), transparent);
  }

  :global(.rail-tip .close) {
    position: absolute;
    top: 2px;
    right: 2px;
    display: grid;
    place-items: center;
    width: 16px;
    height: 16px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--ui-thumb, #fff);
    color: inherit;
    cursor: pointer;
    opacity: 0.7;
  }

  :global(.rail-tip .close:hover) {
    opacity: 1;
  }

  :global(.rail-tip kbd) {
    font: inherit;
    opacity: 0.6;
  }
</style>
