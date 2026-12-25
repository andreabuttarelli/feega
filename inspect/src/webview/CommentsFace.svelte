<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { FaceProps } from './chat-registry.svelte';

  let { comments, oncloseface }: FaceProps = $props();
</script>

<section class="face" data-testid="face-comments" aria-label="Comments">
  <header>
    <h2>comments</h2>
    <button type="button" class="close" aria-label="Close comments" title="close" data-testid="comments-close" onclick={oncloseface}><X size={18} /></button>
  </header>
  <div class="body">{@render comments?.()}</div>
</section>

<style>
  .face {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    color: var(--ui-text);
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    padding: 4px 14px 8px 22px;
  }

  h2 {
    margin: 0;
    font-size: var(--sh-t15);
    font-weight: 600;
  }

  .close {
    display: grid;
    place-items: center;
    width: var(--sh-h32);
    height: var(--sh-h32);
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: var(--sh-card);
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .close:hover {
    background: var(--sh-hover);
    color: var(--ui-text);
  }

  .body {
    flex: 1;
    min-height: 0;
    padding: 0 10px 12px;
    overflow: auto;
    --ui-text-sm: var(--sh-t15);
    --ui-text-xs: var(--sh-t13);
    --ui-radius-sm: 999px;
    --ui-input: var(--sh-card);
    --ui-accent: var(--sh-warm);
    --ui-divider: transparent;
  }

  .body :global(textarea) {
    border-radius: 16px;
    padding: 10px 14px;
  }

  .body :global(input:not([type='checkbox'])) {
    height: var(--sh-h36);
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-card);
    color: var(--ui-text);
    font: inherit;
  }

  .body :global(.send) {
    height: var(--sh-h32);
    padding: 0 16px;
  }

  .body :global(.link) {
    min-height: 28px;
    white-space: nowrap;
  }

  .body :global(.actions) {
    flex-wrap: wrap;
    gap: 4px 12px;
  }

  .body :global(.thread) {
    border-radius: 18px;
    padding: 12px;
  }
</style>
