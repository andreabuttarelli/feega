<script lang="ts">
  import { acceptOffer, dismissOffer, goBack, view } from './view-actions.svelte';
</script>

{#if view.offer || view.back}
  <div class="line" role="status" data-testid="view-line">
    {#if view.offer}
      <span class="text" data-testid="view-offer">feego wants to show you {view.offer.text}</span>
      <button type="button" class="go" data-testid="view-accept" onclick={acceptOffer}>show me</button>
      <button type="button" class="x" aria-label="dismiss" data-testid="view-dismiss" onclick={dismissOffer}>x</button>
    {:else}
      <button type="button" class="go" data-testid="view-back" onclick={goBack}>{view.back}</button>
    {/if}
  </div>
{/if}

<style>
  .line {
    position: fixed;
    right: 24px;
    bottom: 84px;
    z-index: 200;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 8px 8px 16px;
    border-radius: 24px;
    background: #1c1c1c;
    color: #e5e5e5;
    font-size: 13px;
    -webkit-app-region: no-drag;
  }

  .line:has(.go:only-child) {
    padding: 8px;
  }

  button {
    border: 0;
    cursor: pointer;
    font: inherit;
  }

  .go {
    padding: 6px 14px;
    border-radius: 18px;
    background: #262626;
    color: #fff;
  }

  .x {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: transparent;
    color: #a3a3a3;
  }
</style>
