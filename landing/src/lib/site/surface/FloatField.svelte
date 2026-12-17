<script lang="ts">
  import Dither from '../home/Dither.svelte';
  import type { Scene } from '../home/dither';
  import { FLOAT_DISTANCE_PX, floatDelaySeconds, floatOpacity, floatSeconds, type Floater } from './float';
  import { LOGOS } from './logos';

  let { items, scene, label }: { items: readonly Floater[]; scene: Scene; label: string } = $props();
</script>

<div class="field" role="img" aria-label={label} style:--distance="{FLOAT_DISTANCE_PX}px">
  <div class="sky" aria-hidden="true"><Dither {scene} /></div>
  {#each items as item, i (item.name)}
    <span
      class="item"
      aria-hidden="true"
      style:left="{item.x}%"
      style:top="{item.y}%"
      style:width="{item.size}px"
      style:height="{item.size}px"
      style:opacity={floatOpacity(item.depth)}
      style:--seconds="{floatSeconds(item.depth)}s"
      style:--delay="{floatDelaySeconds(i)}s"
      style:--glyph="{Math.round(item.size * 0.5)}px"
    >
      {@html LOGOS[item.logo]}
    </span>
  {/each}
</div>

<style>
  .field {
    position: relative;
    width: 100%;
    height: 320px;
    overflow: hidden;
    border-radius: 20px;
    background: #0b0b0b;
  }

  .sky {
    position: absolute;
    inset: 0;
    opacity: 0.55;
  }

  .sky::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse at center, transparent 30%, #0b0b0b 100%);
  }

  .item {
    position: absolute;
    display: grid;
    place-items: center;
    translate: -50% -50%;
    border-radius: 50%;
    background: #fff;
    color: #111;
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.5);
    animation: float var(--seconds) ease-in-out var(--delay) infinite alternate;
  }

  .item :global(svg) {
    width: var(--glyph);
    height: var(--glyph);
  }

  @keyframes float {
    from {
      transform: translateY(calc(var(--distance) * -1));
    }

    to {
      transform: translateY(var(--distance));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .item {
      animation: none;
    }
  }

  @media (max-width: 640px) {
    .field {
      height: 280px;
    }
  }
</style>
