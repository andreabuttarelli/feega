<script lang="ts">
  import { FEEGO_SIZE, drawFeego } from './pixel-feego';

  type Props = { width?: number };

  let { width = 220 }: Props = $props();
  let canvas = $state<HTMLCanvasElement>();

  $effect(() => {
    if (!canvas) {
      return;
    }
    const target = canvas;
    const start = performance.now();
    const timer = setInterval(() => drawFeego(target, (performance.now() - start) / 1000), 100);
    drawFeego(target, 0);

    return () => clearInterval(timer);
  });
</script>

<canvas bind:this={canvas} width={FEEGO_SIZE.width} height={FEEGO_SIZE.height} style="width:{width}px;height:{(width * FEEGO_SIZE.height) / FEEGO_SIZE.width}px" aria-hidden="true"></canvas>

<style>
  canvas {
    image-rendering: pixelated;
  }
</style>
