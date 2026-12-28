<script lang="ts">
  import { onMount } from 'svelte';
  import X from '@lucide/svelte/icons/x';

  export type Line = { id: string; text: string; sticky: boolean; label: string | null; run: () => void; close: () => void; onhold?: (held: boolean) => void; other?: { label: string; run: () => void } };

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
  <div class="line" class:choice={line.other} role="status" data-testid="notice-line" onpointerenter={() => line.onhold?.(true)} onpointerleave={() => line.onhold?.(false)} onfocusin={() => line.onhold?.(true)} onfocusout={() => line.onhold?.(false)}>
    <span class="text" title={line.text}>{line.text}</span>
    {#if line.other}<button type="button" class="alt" data-testid="notice-other" onclick={line.other.run}>{line.other.label}</button>{/if}
    {#if line.label}<button type="button" class="act" data-testid="notice-action" onclick={line.run}>{line.label}</button>{/if}
    {#if !line.other}<button type="button" class="x" aria-label="close" data-testid="notice-close" onclick={line.close}><X size={14} /></button>{/if}
  </div>
{/key}

<style>
  .line {
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: min(760px, 94%);
    padding: 6px 8px 6px 16px;
    border-radius: 20px;
    background: var(--sh-card);
    color: var(--ui-text);
    font-size: var(--sh-t14);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
    pointer-events: auto;
  }

  .text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .line.choice {
    flex-wrap: wrap;
    justify-content: flex-end;
    max-width: min(380px, 94%);
    padding: 12px;
  }

  .choice .text {
    flex-basis: 100%;
    overflow: visible;
    padding: 0 4px;
    line-height: 1.4;
    text-wrap: balance;
    white-space: normal;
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

  .alt {
    flex: none;
    height: var(--sh-h28);
    padding: 0 12px;
    border: 0;
    border-radius: 14px;
    background: var(--ui-input-hover);
    color: var(--ui-text);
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
