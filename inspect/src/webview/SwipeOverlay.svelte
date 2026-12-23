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
    inset: 0;
    z-index: 61;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background-color: #111;
    background-image: radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px);
    background-size: 18px 18px;
  }

  @media (prefers-reduced-motion: reduce) {
    .scrim {
      animation: none;
    }
  }
</style>
