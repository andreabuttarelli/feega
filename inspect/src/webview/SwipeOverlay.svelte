<script lang="ts">
  import type { Snippet } from 'svelte';
  import X from '@lucide/svelte/icons/x';

  type Props = { onclose: () => void; children: Snippet; summary: Snippet };

  let { onclose, children, summary }: Props = $props();

  function key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  }
</script>

<svelte:window onkeydowncapture={key} />

<div class="scrim" role="presentation" onpointerdown={onclose}></div>
<section class="swipe" role="dialog" aria-label="Swipe" data-testid="swipe-overlay">
  <header>
    <h2>Swipe</h2>
    <button type="button" class="close" aria-label="Close" data-testid="swipe-close" onclick={onclose}><X size={14} /></button>
  </header>
  <div class="stage">{@render children()}</div>
  <div class="below">{@render summary()}</div>
</section>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: color-mix(in srgb, #000 55%, transparent);
    animation: scrim-in 160ms ease-out;
  }

  @keyframes scrim-in {
    from {
      opacity: 0;
    }
  }

  .swipe {
    position: fixed;
    top: 50%;
    left: 50%;
    z-index: 41;
    display: flex;
    flex-direction: column;
    width: min(720px, calc(100vw - 96px));
    max-height: calc(100vh - 64px);
    overflow: auto;
    transform: translate(-50%, -50%);
    border-radius: var(--ui-radius-lg, 12px);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 24px 64px rgb(0 0 0 / 0.45);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--ui-space-3) var(--ui-space-4) 0;
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .close {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text);
    cursor: pointer;
  }

  .close:hover {
    background: var(--ui-hover);
  }

  .stage {
    --deck-stack-height: 480px;
  }

  .below {
    border-top: 1px solid var(--ui-divider);
  }
</style>
