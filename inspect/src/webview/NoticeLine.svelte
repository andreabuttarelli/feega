<script lang="ts">
  import { onMount } from 'svelte';
  import X from '@lucide/svelte/icons/x';

  export type Line = { id: string; text: string; sticky: boolean; label: string | null; run: () => void; close: () => void };

  const SELF_CLOSE_MS = 6000;

  let { line }: { line: Line } = $props();

  $effect(() => {
    if (line.sticky) {
      return;
    }
    const timer = setTimeout(line.close, SELF_CLOSE_MS);

    return () => clearTimeout(timer);
  });
</script>

{#key line.id}
  <div class="line" role="status" data-testid="notice-line">
    <span class="text">{line.text}</span>
    {#if line.label}<button type="button" class="act" data-testid="notice-action" onclick={line.run}>{line.label}</button>{/if}
    <button type="button" class="x" aria-label="close" data-testid="notice-close" onclick={line.close}><X size={14} /></button>
  </div>
{/key}

<style>
  .line {
    position: absolute;
    bottom: 70px;
    left: 50%;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: min(520px, 90%);
    padding: 6px 8px 6px 16px;
    transform: translateX(-50%);
    border-radius: 20px;
    background: var(--sh-card);
    color: var(--ui-text);
    font-size: var(--sh-t14);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
  }

  .text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .act {
    flex: none;
    height: var(--sh-h28);
    padding: 0 12px;
    border: 0;
    border-radius: 14px;
    background: var(--ui-orange);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }

  .x {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h28);
    height: var(--sh-h28);
    padding: 0;
    border: 0;
    border-radius: 14px;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .x:hover {
    background: var(--ui-input-hover);
  }
</style>
