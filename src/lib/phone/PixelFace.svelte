<script lang="ts">
  import { onMount } from 'svelte';
  import { DOT, STAGE, STEPS_PER_SECOND, TONE_RGB, WaveMood, eyeAt, stepOf, waveOf, type Frame } from '../../../packages/pixel-wave/src/wave';

  type Props = { mood?: WaveMood; lifted?: boolean };

  let { mood = WaveMood.Waiting, lifted = false }: Props = $props();

  const DENSITY = 3;
  const REST_SECONDS = 1.9;

  let canvas = $state<HTMLCanvasElement>();
  let eye = $state({ x: 0, y: 0 });

  const draw = (context: CanvasRenderingContext2D, frame: Frame) => {
    context.setTransform(DENSITY, 0, 0, DENSITY, 0, 0);
    context.clearRect(0, 0, STAGE.width, STAGE.height);

    for (const { tone, alpha, rects } of frame.groups) {
      const { r, g, b } = TONE_RGB[tone];
      context.fillStyle = `rgba(${r},${g},${b},${alpha})`;
      context.beginPath();
      for (let i = 0; i < rects.length; i += 2) {
        context.rect(rects[i], rects[i + 1], DOT, DOT);
      }
      context.fill();
    }

  };

  onMount(() => {
    const context = canvas?.getContext('2d');
    if (!context) {
      return;
    }

    const wave = waveOf(mood);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frameRequest = 0;
    let lastStep = -1;
    let visible = true;
    const started = performance.now();

    if (reduced) {
      draw(context, wave.frame(REST_SECONDS));

      return;
    }

    const tick = () => {
      frameRequest = 0;
      if (!visible) {
        return;
      }

      const seconds = (performance.now() - started) / 1000;
      eye = eyeAt(seconds);
      const step = Math.round(stepOf(seconds) * STEPS_PER_SECOND);
      if (step !== lastStep) {
        lastStep = step;
        draw(context, wave.frame(seconds));
      }
      frameRequest = requestAnimationFrame(tick);
    };

    let inView = true;
    const show = () => {
      visible = !document.hidden && inView;
      visible && !frameRequest && (frameRequest = requestAnimationFrame(tick));
    };

    const watcher = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      show();
    });
    watcher.observe(canvas as HTMLCanvasElement);
    document.addEventListener('visibilitychange', show);
    show();

    return () => {
      cancelAnimationFrame(frameRequest);
      watcher.disconnect();
      document.removeEventListener('visibilitychange', show);
    };
  });
</script>

<div class="stage" class:lifted aria-hidden="true">
  <canvas bind:this={canvas} width={STAGE.width * DENSITY} height={STAGE.height * DENSITY}></canvas>
  <div class="face" style="--x: {eye.x}px; --y: {eye.y}px"><i></i><i></i></div>
</div>

<style>
  .stage {
    position: absolute;
    top: clamp(-120px, calc(100dvh - 844px), 0px);
    left: 50%;
    width: 390px;
    height: 520px;
    transform: translateX(-50%);
    pointer-events: none;
  }

  .lifted {
    transform: translateX(-50%) translateY(-56px);
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 390px;
    height: 520px;
  }

  .face {
    position: absolute;
    left: calc(195px - 48px);
    top: calc(254px - 48px);
    width: 96px;
    height: 96px;
    border-radius: 50%;
    background: #1f5eff;
    box-shadow: 0 0 70px rgba(31, 94, 255, 0.35);
  }

  .face i {
    position: absolute;
    top: 33px;
    left: 32px;
    width: 12px;
    height: 21px;
    border-radius: 7px;
    background: #fff;
    transform: translate(var(--x, 0), var(--y, 0));
  }

  .face i + i {
    left: 52px;
  }
</style>
