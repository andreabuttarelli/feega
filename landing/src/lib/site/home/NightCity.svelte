<script lang="ts">
  import { onMount } from 'svelte';
  import { nightCell } from './dither';

  const CELL_PX = 6;

  let { startsAt }: { startsAt: string } = $props();

  let canvas: HTMLCanvasElement;

  function paint(parent: HTMLElement, width: number, height: number) {
    const ctx = canvas.getContext('2d');
    if (!ctx || width === 0 || height === 0) {
      return;
    }

    const start = parent.querySelector(startsAt)?.getBoundingClientRect().top ?? parent.getBoundingClientRect().top;
    const blackRows = Math.max(0, Math.floor((start - parent.getBoundingClientRect().top) / CELL_PX));
    const grid = { cols: Math.ceil(width / CELL_PX), rows: Math.ceil(height / CELL_PX), blackRows };
    const cell = nightCell(grid);
    canvas.width = grid.cols;
    canvas.height = grid.rows;

    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        ctx.fillStyle = cell(x, y);
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  onMount(() => {
    const parent = canvas.parentElement;
    if (!parent) {
      return;
    }

    const watch = new ResizeObserver(() => paint(parent, parent.clientWidth, parent.clientHeight));
    watch.observe(parent);

    return () => watch.disconnect();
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
