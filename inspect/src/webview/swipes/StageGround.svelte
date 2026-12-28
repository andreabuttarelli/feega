<script lang="ts">
  import { fieldCells, projectPalette, tintOfDrag } from '../../../../packages/swipe-model/src';

  let { project, x = 0 }: { project: string; x?: number } = $props();

  const COLS = 40;
  const ROWS = 56;

  const tint = $derived(tintOfDrag(x));
  const colors = $derived(projectPalette(project));

  let canvas = $state<HTMLCanvasElement>();

  $effect(() => {
    const ctx = canvas?.getContext('2d');
    if (!ctx) {
      return;
    }

    fieldCells({ cols: COLS, rows: ROWS, colors, phase: 0 }).forEach((cell, at) => {
      ctx.fillStyle = colors[cell];
      ctx.fillRect(at % COLS, Math.floor(at / COLS), 1, 1);
    });
  });
</script>

<div class="ground" aria-hidden="true">
  <canvas bind:this={canvas} width={COLS} height={ROWS}></canvas>
  <i class="veil"></i>
  <i class="yes" style:opacity={tint.yes}></i>
  <i class="no" style:opacity={tint.no}></i>
</div>

<style>
  .ground,
  canvas,
  i {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .ground {
    overflow: hidden;
    border-radius: inherit;
    background: #080808;
  }

  canvas {
    image-rendering: pixelated;
    filter: blur(6px);
    transform: scale(1.06);
  }

  .veil {
    background: rgb(8 8 8 / 0.5);
    backdrop-filter: blur(10px);
  }

  .yes {
    background: #ff5100;
  }

  .no {
    background: #004dff;
  }
</style>
