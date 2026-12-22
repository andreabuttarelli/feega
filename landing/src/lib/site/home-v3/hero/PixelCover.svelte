<script lang="ts">
  import { onMount } from 'svelte';
  import { COLS } from '../../home/dither';
  import { heroCell } from './hero-scene';

  const CARD_WIDTH_PX = 550;
  const CELL_PX = CARD_WIDTH_PX / COLS;
  const STEP_MS = 130;

  const RGB: Record<string, readonly [number, number, number]> = {
    '#0a0a0a': [10, 10, 10],
    '#001a66': [0, 26, 102],
    '#0038a8': [0, 56, 168],
    '#004dff': [0, 77, 255],
    '#ff5100': [255, 81, 0],
    '#ff8a3d': [255, 138, 61],
    '#8fb0ff': [143, 176, 255]
  };

  let host: HTMLElement;
  let canvas: HTMLCanvasElement;

  onMount(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cols = 0;
    let rows = 0;
    let image: ImageData | null = null;
    let visible = true;
    let raf = 0;
    let lastAt = 0;
    let elapsed = 0;

    const resize = (width: number, height: number): void => {
      if (width === 0 || height === 0) {
        return;
      }

      const nextCols = Math.ceil(width / CELL_PX);
      const nextRows = Math.ceil(height / CELL_PX);
      if (nextCols === cols && nextRows === rows) {
        return;
      }

      cols = nextCols;
      rows = nextRows;
      canvas.width = cols;
      canvas.height = rows;
      image = ctx.createImageData(cols, rows);
    };

    const paint = (time: number): void => {
      if (!image || cols === 0 || rows === 0) {
        return;
      }

      const cell = heroCell({ cols, rows }, time);
      const data = image.data;
      let offset = 0;

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const color = RGB[cell(x, y)] ?? RGB['#0a0a0a'];
          data[offset] = color[0];
          data[offset + 1] = color[1];
          data[offset + 2] = color[2];
          data[offset + 3] = 255;
          offset += 4;
        }
      }

      ctx.putImageData(image, 0, 0);
    };

    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      if (lastAt !== 0 && now - lastAt < STEP_MS) {
        return;
      }

      if (lastAt !== 0) {
        elapsed += (now - lastAt) / 1000;
      }

      lastAt = now;
      paint(elapsed);
    };

    const watchSize = new ResizeObserver(([entry]) => {
      resize(entry.contentRect.width, entry.contentRect.height);
      paint(elapsed);
    });
    watchSize.observe(host);

    if (reduced) {
      return () => watchSize.disconnect();
    }

    const watchVisible = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === visible) {
        return;
      }

      visible = entry.isIntersecting;
      if (!visible) {
        cancelAnimationFrame(raf);
        lastAt = 0;
        return;
      }

      raf = requestAnimationFrame(tick);
    });
    watchVisible.observe(host);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      watchVisible.disconnect();
      watchSize.disconnect();
    };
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
    image-rendering: pixelated;
  }
</style>
