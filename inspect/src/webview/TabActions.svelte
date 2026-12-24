<script lang="ts">
  import { tabActions } from './tab-actions.svelte';
</script>

<div class="actions" data-testid="tab-actions">
  {#if tabActions.share}{@render tabActions.share()}{/if}
  {#if tabActions.publish}{@render tabActions.publish()}{/if}
</div>

<style>
  .actions {
    display: flex;
    align-items: center;
    flex: 1;
    justify-content: flex-end;
    gap: 6px;
    margin-right: 8px;
    -webkit-app-region: no-drag;
  }

  .actions :global(.review-trigger),
  .actions :global(.publish-trigger) {
    height: 32px;
    padding: 0 14px;
    border: 0;
    border-radius: 16px;
    font: inherit;
    font-size: 14px;
    text-transform: lowercase;
    cursor: pointer;
  }

  .actions :global(.review-trigger) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .actions :global(.review-trigger:hover) {
    background: var(--ui-input-hover);
  }

  .actions :global(.publish-trigger) {
    background: var(--ui-orange);
    color: #fff;
  }

  .actions :global(.publish-trigger:hover) {
    filter: brightness(1.1);
  }

  .actions :global(.panel),
  :global(body:has(.chat-layout) .review-popover) {
    border-radius: 28px;
    padding: 16px;
    background: #1c1c1c;
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.5);
  }

  .actions :global(.panel .primary),
  :global(body:has(.chat-layout) .review-popover .primary) {
    height: 44px;
    border-radius: 22px;
    background: var(--ui-orange);
    color: #fff;
  }

  :global(body:has(.chat-layout) .review-popover .secondary) {
    border-radius: 22px;
  }
</style>
