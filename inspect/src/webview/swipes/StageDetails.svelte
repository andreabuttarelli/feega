<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { markdownParts } from '../ai-markdown';
  import { holdOpen } from '../open-panels';

  let { text, onclose }: { text: string; onclose: () => void } = $props();

  const parts = $derived(markdownParts(text));

  $effect(() => holdOpen({ close: onclose }));
</script>

<div class="details" data-testid="swipe-details-panel">
  <button type="button" aria-label="Close details" onclick={onclose}><X size={14} /></button>
  <div class="text">{@html [...parts.stable, parts.tail].join('')}</div>
</div>

<style>
  .details {
    position: absolute;
    inset: 0;
    z-index: 6;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-radius: inherit;
    background: rgb(10 10 10 / 0.97);
    color: #e6e6e6;
    user-select: text;
    cursor: auto;
  }

  button {
    display: grid;
    flex: none;
    align-self: flex-end;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.1);
    color: #fff;
    cursor: pointer;
  }

  .text {
    min-height: 0;
    overflow: auto;
    padding: 0 12px 12px;
    font-size: 13px;
    line-height: 1.55;
    overflow-wrap: anywhere;
  }

  .text :global(pre) {
    overflow: auto;
  }
</style>
