<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import { ApprovalState, type ApprovalView } from '../host/page-approval-types';

  type Props = { name: string; count: number; open: boolean; approval: ApprovalView | null; mine: boolean; commentsOn: boolean; oncomment: () => void; onopen: () => void; onclose: () => void; onapprove: () => void; onwithdraw: () => void; children: Snippet };

  let { name, count, open, approval, mine, commentsOn, oncomment, onopen, onclose, onapprove, onwithdraw, children }: Props = $props();

  const approved = $derived(approval?.state === ApprovalState.Approved);
  const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
</script>

<header class="top" data-testid="guest-top"><b>{name}</b></header>

<div class="dock">
  {#if open}
    <section class="sheet" data-testid="guest-sheet">
      <button type="button" class="close" aria-label="Close" data-testid="guest-close" onclick={onclose}><X size={20} /></button>
      {@render children()}
    </section>
  {:else}
    <div class="bar" data-testid="guest-bar">
      {#if commentsOn}
        <button type="button" class="act" data-testid="guest-comment" onclick={oncomment}>Comment</button>
      {/if}
      {#if count > 0}
        <button type="button" class="act count" data-testid="guest-open" onclick={onopen}>{count}</button>
      {/if}
      {#if approval && approved}
        <span class="said" data-testid="guest-approved">Approved by {approval.by}</span>
        {#if mine}<button type="button" class="act" data-testid="guest-withdraw" onclick={onwithdraw}>Withdraw</button>{/if}
      {:else}
        <button type="button" class="act" data-testid="guest-approve" onclick={onapprove}>Approve</button>
      {/if}
    </div>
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

  .bar {
    display: flex;
    align-items: center;
    gap: 4px;
    box-sizing: border-box;
    height: 44px;
    padding: 0 6px;
    border-radius: 22px;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: 14px;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.4);
  }

  .act {
    min-height: 44px;
    padding: 0 12px;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .count {
    padding: 0 8px;
    color: var(--ui-text-2);
  }

  .said {
    padding: 0 8px;
    color: var(--ui-text-2);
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
