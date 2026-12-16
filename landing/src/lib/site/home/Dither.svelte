<script lang="ts">
  import { onMount } from 'svelte';
  import { COLS, ROWS, sceneCell, type Scene } from './dither';

  let { scene }: { scene: Scene } = $props();

  let canvas: HTMLCanvasElement;

  onMount(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        ctx.fillStyle = sceneCell(scene, x, y);
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
</script>

<canvas bind:this={canvas} width={COLS} height={ROWS} aria-hidden="true"></canvas>

<style>
  canvas {
    position: absolute;
    top: 50%;
    left: 50%;
    width: max(100%, 550px);
    height: 260px;
    object-fit: cover;
    transform: translate(-50%, -50%);
    image-rendering: pixelated;
  }
</style>
