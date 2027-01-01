<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { StagePicture } from './home-bridge';
  import { cardsFor } from './stage-picture';

  const LINE_GAP_PX = 14;
  const LINE_ROOM_PX = 110;

  let { children, line = null, picture = null, keyFor = () => '' }: { children?: Snippet; line?: string | null; picture?: StagePicture | null; keyFor?: (stage: { w: number; h: number }) => string } = $props();
  let width = $state(0);
  let height = $state(0);

  const cards = $derived(cardsFor(picture, keyFor({ w: width, h: height })));

  const under = $derived(cards.length === 0 ? null : Math.min(cards[0].y + cards[0].h + LINE_GAP_PX, Math.max(0, height - LINE_ROOM_PX)));
</script>

<div class="wait" data-testid="stage-wait" bind:clientWidth={width} bind:clientHeight={height}>
  {#if line !== null}
    {#each cards as card (card.x)}<img class="card" src={card.src} alt="" style:left="{card.x}px" style:top="{card.y}px" style:width="{card.w}px" style:height="{card.h}px" data-testid="stage-wait-card" />{/each}
    {#if cards.length === 0}<i aria-hidden="true"></i>{/if}
    <p role="status" data-testid="stage-wait-line" style:top={under === null ? null : `${under}px`}>{line}</p>
  {/if}
  {@render children?.()}
</div>

<style>
  .wait {
    position: absolute;
    inset: 0;
    z-index: 21;
    overflow: hidden;
    container-type: inline-size;
    background-color: var(--canvas-bg, var(--ui-canvas-bg));
    background-image: radial-gradient(circle, var(--canvas-dot, color-mix(in srgb, var(--ui-text) 14%, transparent)) 1px, transparent 1px);
    background-size: 24px 24px;
  }

  .card {
    position: absolute;
  }

  i {
    position: absolute;
    top: 50%;
    left: 44px;
    width: calc(100% - 88px);
    aspect-ratio: 1.6;
    border-radius: 4px;
    background: linear-gradient(100deg, #232323 40%, #2b2b2b 50%, #232323 60%) 0 0 / 300% 100%;
    transform: translateY(-50%);
    animation: calm 2.4s linear infinite;
  }

  p {
    position: absolute;
    right: 0;
    top: calc(50% + (100cqw - 88px) / 3.2 + 14px);
    left: 0;
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
    text-align: center;
  }

  @keyframes calm {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: 0 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    i {
      animation: none;
    }
  }
</style>
