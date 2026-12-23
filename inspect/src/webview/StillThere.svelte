<script lang="ts">
  import { ToHost } from '../messages';
  import { toHost } from './host';
  import { lease } from './lease-state.svelte';

  const stay = () => {
    lease.seconds = null;
    toHost({ kind: ToHost.Stay });
  };

  const touched = () => {
    if (lease.seconds !== null) {
      stay();
    }
  };
</script>

<svelte:window onpointerdowncapture={touched} onkeydowncapture={touched} />

{#if lease.seconds !== null}
  <aside class="still" role="alertdialog" aria-label="Still there?" data-testid="still-there">
    <p><b>Still there?</b> Your project goes to sleep in {lease.seconds} seconds.</p>
    <button type="button" onclick={stay} data-testid="still-there-stay">Stay</button>
  </aside>
{/if}

<style>
  .still {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 90;
    display: flex;
    align-items: center;
    gap: 14px;
    max-width: calc(100vw - 32px);
    padding: 12px 14px 12px 16px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  p {
    margin: 0;
  }

  @media (max-width: 600px) {
    .still {
      right: 12px;
      bottom: calc(112px + env(safe-area-inset-bottom));
      left: 12px;
      max-width: none;
      justify-content: space-between;
    }
  }

  button {
    min-height: 44px;
    padding: 8px 18px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-orange);
    color: #fff;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }
</style>
