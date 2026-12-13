<script lang="ts">
  import X from '@lucide/svelte/icons/x';

  let { onstar, ondismiss }: { onstar: () => void; ondismiss: () => void } = $props();
</script>

<div class="star" role="status" data-testid="star-prompt">
  <span>Feega is free and open source. A star on GitHub helps a lot.</span>
  <button type="button" class="action" data-testid="star-prompt-star" onclick={onstar}>⭐ Star on GitHub</button>
  <button type="button" class="close" title="Dismiss" aria-label="Dismiss" data-testid="star-prompt-dismiss" onclick={ondismiss}><X size={12} /></button>
</div>

<style>
  .star {
    width: max-content;
    max-width: calc(100% - 24px);
    position: absolute;
    bottom: 12px;
    left: 50%;
    z-index: 3;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px 6px 12px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
  }

  .action {
    flex: none;
    white-space: nowrap;
    padding: 3px 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .action:hover,
  .action:focus-visible {
    border-color: var(--ui-accent);
  }

  .close {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .close:hover,
  .close:focus-visible {
    color: var(--ui-text);
  }
</style>
