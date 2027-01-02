<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { GLOW_CELL_PX, GLOW_HEIGHT_PX, GLOW_STEPS_PER_SECOND, paintGlow } from './chat-glow';

  const MS_PER_SECOND = 1000;
  const FADE_MS = 700;
  const ROWS = GLOW_HEIGHT_PX / GLOW_CELL_PX;

  let canvas = $state<HTMLCanvasElement>();
  let width = $state(0);
  let shown = $state(true);
  let still = $state(false);

  const columns = $derived(Math.ceil(width / GLOW_CELL_PX));

  onMount(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const readMotion = () => (still = motion.matches);
    const observer = new IntersectionObserver(([entry]) => (shown = entry.isIntersecting));

    readMotion();
    motion.addEventListener('change', readMotion);
    observer.observe(canvas!);

    return () => {
      motion.removeEventListener('change', readMotion);
      observer.disconnect();
    };
  });

  $effect(() => {
    const context = canvas?.getContext('2d');
    if (!context || !columns || !shown) {
      return;
    }

    context.canvas.width = columns;
    context.canvas.height = ROWS;
    const image = context.createImageData(columns, ROWS);
    const paint = () => {
      paintGlow(image.data, columns, ROWS, performance.now() / MS_PER_SECOND);
      context.putImageData(image, 0, 0);
    };

    paint();
    if (still) {
      return;
    }

    const timer = setInterval(() => !document.hidden && paint(), MS_PER_SECOND / GLOW_STEPS_PER_SECOND);

    return () => clearInterval(timer);
  });
</script>

<div class="chat-glow" aria-hidden="true" data-testid="chat-glow" data-still={still} bind:clientWidth={width} style:height={`${GLOW_HEIGHT_PX}px`} transition:fade={{ duration: FADE_MS }}>
  <canvas bind:this={canvas} style:width={`${columns * GLOW_CELL_PX}px`}></canvas>
</div>

<style>
  .chat-glow {
    position: absolute;
    z-index: -1;
    inset: auto 0 0;
    overflow: hidden;
    border-radius: 0 0 var(--ui-radius-md) var(--ui-radius-md);
    pointer-events: none;
  }

  canvas {
    display: block;
    height: 100%;
    image-rendering: pixelated;
  }
</style>
