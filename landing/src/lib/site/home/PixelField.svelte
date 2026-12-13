<script lang="ts">
  import { onMount } from 'svelte';
  import { PIXEL_PALETTE, pixelShade } from './pixel-field';

  const PIXEL = 12;
  const FRAME_MS = 1000 / 12;

  let canvas: HTMLCanvasElement;

  onMount(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cols = 0;
    let rows = 0;
    let raf = 0;
    let last = 0;
    const t0 = performance.now();

    const size = () => {
      cols = Math.ceil(canvas.clientWidth / PIXEL);
      rows = Math.ceil(canvas.clientHeight / PIXEL);
      canvas.width = cols;
      canvas.height = rows;
    };

    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          ctx.fillStyle = PIXEL_PALETTE[pixelShade(x, y, cols, rows, t)];
          ctx.fillRect(x, y, 1, 1);
        }
      }
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < FRAME_MS) {
        return;
      }
      last = now;
      draw(now);
    };

    const observer = new ResizeObserver(() => {
      size();
      draw(performance.now());
    });
    observer.observe(canvas);
    size();
    draw(t0);

    if (!still) {
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  });
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
  }
</style>
