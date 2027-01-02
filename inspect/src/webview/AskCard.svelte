<script lang="ts">
  import type { Snippet } from 'svelte';
  import CloseButton from './CloseButton.svelte';

  type Props = { who?: Snippet; text: string; action: string; testid: string; onaction: () => void; ondismiss: () => void };

  let { who, text, action, testid, onaction, ondismiss }: Props = $props();
</script>

<div class="card" role="status" data-testid="{testid}-line">
  <div class="head">
    <span class="who" data-testid="{testid}-who">{@render who?.()}</span>
    <CloseButton onclose={ondismiss} />
  </div>
  <p class="text clamp" title={text} data-testid="{testid}-offer">{text}</p>
  <button type="button" class="go" data-testid="{testid}-accept" onclick={onaction}>{action}</button>
</div>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    box-sizing: border-box;
    width: 360px;
    max-width: 100%;
    padding: 10px 12px 12px 14px;
    border-radius: var(--ui-radius-lg);
    background: var(--sh-card);
    color: var(--ui-text);
    box-shadow: var(--sh-shadow);
    text-align: left;
    pointer-events: auto;
    -webkit-app-region: no-drag;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .who {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    white-space: nowrap;
  }

  .text {
    margin: 0;
    font-size: var(--sh-t14);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .clamp {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .go {
    align-self: flex-end;
    height: var(--sh-h32);
    margin-top: 2px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-orange);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }

  .go:hover {
    background: var(--sh-warm-hover);
  }
</style>
