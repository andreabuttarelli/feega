<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { colorOf } from '../../../packages/faces/src';
  import { GLOW_HEIGHT_PX, GLOW_STEPS_PER_SECOND, paintGlow } from './chat-glow';

  const MS_PER_SECOND = 1000;
  const FADE_MS = 700;

  let { color }: { color: string } = $props();

  let canvas = $state<HTMLCanvasElement>();
  let width = $state(0);
  let shown = $state(true);
  let still = $state(false);

  const shades = $derived(colorOf(color).ramp);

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
    if (!context || !width || !shown) {
      return;
    }

    const ratio = window.devicePixelRatio;
    context.canvas.width = width * ratio;
    context.canvas.height = GLOW_HEIGHT_PX * ratio;
    context.scale(ratio, ratio);
    const paint = () => paintGlow(context, width, shades, performance.now() / MS_PER_SECOND);

    paint();
    if (still) {
      return;
    }

    const timer = setInterval(() => !document.hidden && paint(), MS_PER_SECOND / GLOW_STEPS_PER_SECOND);

    return () => clearInterval(timer);
  });
</script>

<div class="chat-glow" aria-hidden="true" data-testid="chat-glow" data-still={still} bind:clientWidth={width} style:height={`${GLOW_HEIGHT_PX}px`} transition:fade={{ duration: FADE_MS }}>
  <canvas bind:this={canvas}></canvas>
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
    width: 100%;
    height: 100%;
  }
</style>
