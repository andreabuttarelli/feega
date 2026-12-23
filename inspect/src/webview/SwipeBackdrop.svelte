<script lang="ts">
  import { onMount } from 'svelte';
  import { COLS, ROWS, sceneCell, type Scene } from '../../../packages/swipe-model/src/pixel-scene';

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
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    image-rendering: pixelated;
  }
</style>
