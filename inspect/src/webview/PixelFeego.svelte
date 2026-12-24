<script lang="ts">
  import { canvasSize, drawFeego, gridFor } from './pixel-feego';

  type Props = { width?: number };

  let { width = 220 }: Props = $props();
  let canvas = $state<HTMLCanvasElement>();

  const ratio = window.devicePixelRatio || 1;
  const grid = $derived(gridFor(width, ratio));
  const size = $derived(canvasSize(grid));

  $effect(() => {
    if (!canvas) {
      return;
    }
    const target = canvas;
    const current = grid;
    const start = performance.now();
    const timer = setInterval(() => drawFeego(target, (performance.now() - start) / 1000, current), 100);
    drawFeego(target, 0, current);

    return () => clearInterval(timer);
  });
</script>

<canvas bind:this={canvas} width={size.width} height={size.height} style="width:{size.width / ratio}px;height:{size.height / ratio}px" aria-hidden="true"></canvas>

<style>
  canvas {
    image-rendering: pixelated;
  }
</style>
