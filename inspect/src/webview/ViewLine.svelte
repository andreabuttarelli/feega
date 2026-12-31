<script lang="ts">
  import { acceptOffer, dismissOffer, goBack, view } from './view-actions.svelte';
</script>

{#if view.offer || view.back}
  <div class="line" role="status" data-testid="view-line">
    {#if view.offer}
      <span class="text" data-testid="view-offer">Your agent wants to show you {view.offer.text}</span>
      <button type="button" class="go" data-testid="view-accept" onclick={acceptOffer}>show me</button>
      <button type="button" class="x" aria-label="dismiss" data-testid="view-dismiss" onclick={dismissOffer}>x</button>
    {:else}
      <button type="button" class="go" data-testid="view-back" onclick={goBack}>{view.back}</button>
    {/if}
  </div>
{/if}

<style>
  .line {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 4px 4px 14px;
    border-radius: 999px;
    background: var(--sh-card);
    color: var(--ui-text);
    font-size: var(--sh-t14);
    box-shadow: var(--sh-shadow);
    pointer-events: auto;
    -webkit-app-region: no-drag;
  }

  .line:has(.go:only-child) {
    padding: 4px;
  }

  button {
    border: 0;
    cursor: pointer;
    font: inherit;
  }

  .go {
    height: var(--sh-h32);
    padding: 0 14px;
    border-radius: 999px;
    background: var(--sh-hover);
    color: #fff;
  }

  .x {
    width: var(--sh-h28);
    height: var(--sh-h28);
    border-radius: 50%;
    background: transparent;
    color: #a3a3a3;
  }
</style>
