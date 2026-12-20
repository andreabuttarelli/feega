<script lang="ts">
  import { onMount } from 'svelte';
  import { cityCell } from '../home/dither';

  const PIXEL_DESKTOP = 6;
  const PIXEL_MOBILE = 5;
  const DESKTOP_MIN_WIDTH = 900;

  let canvas: HTMLCanvasElement;

  function paint(width: number, height: number): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const pixel = width >= DESKTOP_MIN_WIDTH ? PIXEL_DESKTOP : PIXEL_MOBILE;
    const cols = Math.ceil(width / pixel);
    const rows = Math.ceil(height / pixel);
    const cell = cityCell({ cols, rows });

    canvas.width = cols;
    canvas.height = rows;
    canvas.style.width = `${cols * pixel}px`;
    canvas.style.height = `${rows * pixel}px`;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        ctx.fillStyle = cell(x, y);
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  onMount(() => {
    const parent = canvas.parentElement!;
    const observer = new ResizeObserver(() => paint(parent.clientWidth, parent.clientHeight));
    observer.observe(parent);

    return () => observer.disconnect();
  });
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
  canvas {
    position: absolute;
    left: 50%;
    bottom: 0;
    transform: translateX(-50%);
    image-rendering: pixelated;
  }
</style>
