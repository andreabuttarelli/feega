<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Fit } from './fit';

  let { width, height, fit = Fit.Contain, children }: { width: number; height: number; fit?: Fit; children: Snippet } = $props();

  let box = $state({ w: 0, h: 0 });

  const scale = $derived(box.w === 0 ? 0 : fit === Fit.Width ? box.w / width : Math.min(box.w / width, box.h / height));

  const stageHeight = $derived(fit === Fit.Width && scale > 0 ? box.h / scale : height);
</script>

<div class="box" bind:clientWidth={box.w} bind:clientHeight={box.h}>
  <div class="stage" class:top={fit === Fit.Width} style="width: {width}px; height: {stageHeight}px; --scale: {scale}; opacity: {scale === 0 ? 0 : 1}">
    {@render children()}
  </div>
</div>

<style>
  .box {
    position: absolute;
    inset: 0;
  }

  .stage {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%) scale(var(--scale));
    transform-origin: center;
  }

  .stage.top {
    top: 0;
    transform: translate(-50%, 0) scale(var(--scale));
    transform-origin: top center;
  }
</style>
