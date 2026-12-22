<script lang="ts">
  import type { Snippet } from 'svelte';
  import { clickThrough } from './click-through';

  type Props = { onclose: () => void; children: Snippet };

  let { onclose, children }: Props = $props();

  const goOn = clickThrough();

  function key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  }
</script>

<svelte:window onkeydowncapture={key} />

<div class="scrim" role="presentation" onpointerdown={(event) => (onclose(), void goOn(event))}></div>
<section class="swipe" role="dialog" aria-label="Swipes" data-testid="swipe-overlay">
  {@render children()}
</section>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgb(0 0 0 / 0.42);
    backdrop-filter: blur(6px);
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
    z-index: 61;
    display: flex;
    flex-direction: column;
    width: calc(100vw - 48px);
    height: calc(100vh - 48px);
    overflow: hidden;
    transform: translate(-50%, -50%);
    border-radius: 20px;
    background: var(--ui-backdrop);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 32px 80px rgb(0 0 0 / 0.45);
  }

  @media (prefers-reduced-motion: reduce) {
    .scrim {
      animation: none;
    }
  }
</style>
