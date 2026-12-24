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
    gap: 6px;
    margin-left: auto;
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
</style>
