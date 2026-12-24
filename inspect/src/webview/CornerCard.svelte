<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = { label: string; testid: string; button: { label: string; testid: string; onclick: () => void } | null; children: Snippet };

  let { label, testid, button, children }: Props = $props();
</script>

<aside class="card" role="alertdialog" aria-label={label} data-testid={testid}>
  <p>{@render children()}</p>
  {#if button}
    <button type="button" onclick={button.onclick} data-testid={button.testid}>{button.label}</button>
  {/if}
</aside>

<style>
  .card {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 90;
    display: flex;
    align-items: center;
    gap: 14px;
    max-width: min(480px, calc(100vw - 32px));
    padding: 12px 14px 12px 16px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  p {
    margin: 0;
    overflow-wrap: anywhere;
  }

  @media (max-width: 600px) {
    .card {
      right: 12px;
      bottom: calc(112px + env(safe-area-inset-bottom));
      left: 12px;
      max-width: none;
      justify-content: space-between;
    }
  }

  button {
    flex: none;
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
