<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import { onDestroy } from 'svelte';
  import { CopyState, copyFlash } from './share-view';

  let { text, label, testid }: { text: string; label: string; testid?: string } = $props();

  let shown = $state(CopyState.Idle);
  const flash = copyFlash((state) => (shown = state));

  async function copy() {
    await navigator.clipboard?.writeText(text);
    flash.fire();
  }

  onDestroy(flash.stop);
</script>

<button type="button" class="copy" aria-label={shown === CopyState.Copied ? 'Copied' : label} title={shown === CopyState.Copied ? 'Copied' : label} data-testid={testid} data-state={shown} onclick={copy}>
  {#if shown === CopyState.Copied}
    <span class="check"><Check size={13} /></span>
  {:else}
    <Copy size={13} />
  {/if}
</button>

<style>
  .copy {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .copy:hover {
    color: var(--ui-text);
  }

  .check {
    display: grid;
    color: #30d158;
    animation: check-in 150ms ease-out;
  }

  @keyframes check-in {
    from {
      opacity: 0;
      transform: scale(0.5);
    }

    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .check {
      animation: none;
    }
  }
</style>
