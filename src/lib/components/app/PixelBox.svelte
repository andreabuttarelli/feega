<script lang="ts">
  import { onMount } from 'svelte';
  import { BOX_HEIGHT, BOX_WIDTH, drawBox, stepOfBox } from './pixel-box';

  const MS_PER_SECOND = 1000;
  const MAX_DENSITY = 3;
  const STILL_SECONDS = 2;

  let canvas = $state<HTMLCanvasElement>();

  onMount(() => {
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      return;
    }

    const density = Math.min(window.devicePixelRatio || 1, MAX_DENSITY);
    canvas.width = BOX_WIDTH * density;
    canvas.height = BOX_HEIGHT * density;
    context.setTransform(density, 0, 0, density, 0, 0);

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      drawBox(context, STILL_SECONDS);

      return;
    }

    const startMs = performance.now();
    let drawn = -1;
    let frame = 0;
    let seen = true;

    const tick = () => {
      frame = 0;
      const seconds = (performance.now() - startMs) / MS_PER_SECOND;
      if (stepOfBox(seconds) !== drawn) {
        drawn = stepOfBox(seconds);
        drawBox(context, seconds);
      }
      frame = requestAnimationFrame(tick);
    };

    const watch = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (seen && !document.hidden) {
        frame = requestAnimationFrame(tick);
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      watch();
    });
    observer.observe(canvas);
    document.addEventListener('visibilitychange', watch);
    watch();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', watch);
    };
  });
</script>

<canvas bind:this={canvas} class="box" aria-hidden="true" data-testid="pixel-box"></canvas>

<style>
  .box {
    display: block;
    width: 200px;
    height: 180px;
    margin: 0 auto;
  }
</style>
