<script lang="ts">
  import { onMount } from 'svelte';
  import { COLS } from '../../home/dither';
  import { heroCell } from './hero-scene';

  const CARD_WIDTH_PX = 550;
  const CELL_PX = CARD_WIDTH_PX / COLS;

  let host: HTMLElement;
  let canvas: HTMLCanvasElement;

  const paint = (width: number, height: number): void => {
    const ctx = canvas.getContext('2d');
    if (!ctx || width === 0 || height === 0) {
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    const cols = Math.ceil(width / CELL_PX);
    const rows = Math.ceil(height / CELL_PX);
    const cell = heroCell({ cols, rows });
    const step = CELL_PX * dpr;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        ctx.fillStyle = cell(x, y);
        const left = Math.round(x * step);
        const top = Math.round(y * step);
        ctx.fillRect(left, top, Math.round((x + 1) * step) - left, Math.round((y + 1) * step) - top);
      }
    }
  };

  onMount(() => {
    const watch = new ResizeObserver(([entry]) => paint(entry.contentRect.width, entry.contentRect.height));
    watch.observe(host);

    return () => watch.disconnect();
  });
</script>

<div class="cover" bind:this={host} aria-hidden="true">
  <canvas bind:this={canvas}></canvas>
</div>

<style>
  .cover {
    position: absolute;
    inset: 0;
    background: #7a2500;
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
