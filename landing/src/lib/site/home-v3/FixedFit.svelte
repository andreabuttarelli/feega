<script lang="ts">
  import type { Snippet } from 'svelte';

  let { width, height, children }: { width: number; height: number; children: Snippet } = $props();

  let fitWidth = $state(0);
</script>

<div class="fit" bind:clientWidth={fitWidth} style:--scale={fitWidth / width} style:--w={width} style:--h={height}>
  <div class="inner">{@render children()}</div>
</div>

<style>
  .fit {
    position: relative;
    aspect-ratio: var(--w) / var(--h);
    overflow: hidden;
    border-radius: 16px;
  }

  .inner {
    container: design / inline-size;
    width: calc(var(--w) * 1px);
    height: calc(var(--h) * 1px);
    transform: scale(var(--scale));
    transform-origin: top left;
  }

  @media (min-width: 1100px) {
    .fit {
      aspect-ratio: auto;
      min-height: 0;
      height: 100%;
      overflow: visible;
    }

    .inner {
      width: 100%;
      height: 100%;
      transform: none;
    }
  }
</style>
