<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import { ApprovalState, type ApprovalView } from '../host/page-approval-types';

  type Props = { name: string; count: number; open: boolean; approval: ApprovalView | null; mine: boolean; onopen: () => void; onclose: () => void; onapprove: () => void; onwithdraw: () => void; children: Snippet };

  let { name, count, open, approval, mine, onopen, onclose, onapprove, onwithdraw, children }: Props = $props();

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
    <div class="row">
      <button type="button" class="pill" data-testid="guest-open" onclick={onopen}>{count > 0 ? `Comments (${count})` : 'Tap the page to comment'}</button>
      {#if approval && approved}
        <span class="done" data-testid="guest-approved">Approved by {approval.by} at {timeOf(approval.at)}{#if mine} <button type="button" class="plain" data-testid="guest-withdraw" onclick={onwithdraw}>Withdraw</button>{/if}</span>
      {:else}
        <button type="button" class="pill ghost" data-testid="guest-approve" onclick={onapprove}>{approval ? 'Approve again' : 'Approve this page'}</button>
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

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .ghost {
    background: var(--ui-panel);
    box-shadow: inset 0 0 0 1px var(--sh-warm, #ff5100);
  }

  .done {
    padding: 8px 14px;
    border-radius: 22px;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: 14px;
  }

  .plain {
    min-height: 44px;
    padding: 0 8px;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .pill {
    min-height: 44px;
    padding: 0 18px;
    border: 0;
    border-radius: 22px;
    background: var(--sh-warm, #ff5100);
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
