<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';

  type Props = { name: string; count: number; open: boolean; onopen: () => void; onclose: () => void; children: Snippet };

  let { name, count, open, onopen, onclose, children }: Props = $props();
</script>

<header class="top" data-testid="guest-top"><b>{name}</b></header>

<div class="dock">
  {#if open}
    <section class="sheet" data-testid="guest-sheet">
      <button type="button" class="close" aria-label="Close" data-testid="guest-close" onclick={onclose}><X size={20} /></button>
      {@render children()}
    </section>
  {:else}
    <button type="button" class="pill" data-testid="guest-open" onclick={onopen}>{count > 0 ? `Comments (${count})` : 'Tap the page to comment'}</button>
  {/if}
</div>

<style>
  .top {
    position: fixed;
    top: 0;
    right: 0;
    left: 0;
    z-index: 30;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    height: calc(52px + env(safe-area-inset-top));
    padding-top: env(safe-area-inset-top);
    background: var(--ui-panel);
    color: var(--ui-text);
  }

  .dock {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 40;
    display: flex;
    justify-content: center;
    padding: 0 12px calc(12px + env(safe-area-inset-bottom));
  }

  .pill {
    min-height: 44px;
    padding: 0 18px;
    border: 0;
    border-radius: 22px;
    background: var(--ui-orange);
    color: #fff;
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  }

  .sheet {
    position: relative;
    box-sizing: border-box;
    width: 100%;
    max-height: 70vh;
    overflow-y: auto;
    padding-top: 8px;
    border-radius: 16px;
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 8px 32px rgb(0 0 0 / 0.5);
  }

  .close {
    position: absolute;
    top: 4px;
    right: 4px;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }
</style>
