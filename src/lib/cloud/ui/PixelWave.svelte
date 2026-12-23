<script lang="ts">
  import { onMount } from 'svelte';
  import { DOT, FACE_SIZE, STAGE, TONE_RGB, WaveMood, stepOf, waveOf, type Frame } from '../../../../packages/pixel-wave/src/wave';

  type Props = { mood?: WaveMood };

  let { mood = WaveMood.Waiting }: Props = $props();

  const MS_PER_SECOND = 1000;
  const MAX_DENSITY = 3;
  const WIDE_QUERY = '(min-width: 768px)';
  const WIDE_SCALE = 1.6;
  const STILL_SECONDS = 3;
  const EYE_LEFT = 32;
  const EYE_RIGHT = 52;
  const EYE_TOP = 33;

  let canvas = $state<HTMLCanvasElement>();
  let eyes = $state({ x: 0, y: 0 });
  let on = $state(true);
  let visible = true;
  let still = false;
  let drawn = -1;
  let frameId = 0;
  let startMs = 0;

  const wave = $derived(waveOf(mood, STAGE));

  const paint = (context: CanvasRenderingContext2D, frame: Frame) => {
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

  const secondsNow = () => (still ? STILL_SECONDS : (performance.now() - startMs) / MS_PER_SECOND);

  const tick = () => {
    frameId = 0;
    const context = canvas?.getContext('2d');
    if (!context || !visible) {
      return;
    }

    const seconds = secondsNow();
    const step = stepOf(seconds);
    if (step !== drawn) {
      drawn = step;
      const frame = wave.frame(seconds);
      paint(context, frame);
      eyes = frame.eye;
    }
    if (!still) {
      frameId = requestAnimationFrame(tick);
    }
  };

  const start = () => {
    if (!frameId && visible) {
      frameId = requestAnimationFrame(tick);
    }
  };

  const stop = () => {
    cancelAnimationFrame(frameId);
    frameId = 0;
  };

  $effect(() => {
    void wave;
    drawn = -1;
    start();
  });

  onMount(() => {
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      return;
    }

    const wide = matchMedia(WIDE_QUERY).matches;
    const density = Math.min((window.devicePixelRatio || 1) * (wide ? WIDE_SCALE : 1), MAX_DENSITY);
    canvas.width = STAGE.width * density;
    canvas.height = STAGE.height * density;
    context.setTransform(density, 0, 0, density, 0, 0);
    startMs = performance.now();
    still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    on = !still;

    const watch = () => {
      visible = !document.hidden && seen;
      visible ? start() : stop();
    };
    let seen = true;
    const observer = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      watch();
    });
    observer.observe(canvas);
    document.addEventListener('visibilitychange', watch);
    start();

    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener('visibilitychange', watch);
    };
  });
</script>

<div class="stage" aria-hidden="true" data-testid="pixel-wave" data-animated={on}>
  <canvas bind:this={canvas}></canvas>
  <div class="face" style:left="{(STAGE.width - FACE_SIZE) / 2}px" style:top="{STAGE.cy - FACE_SIZE / 2}px">
    <i style:left="{EYE_LEFT}px" style:top="{EYE_TOP}px" style:transform="translate({eyes.x}px, {eyes.y}px)"></i>
    <i style:left="{EYE_RIGHT}px" style:top="{EYE_TOP}px" style:transform="translate({eyes.x}px, {eyes.y}px)"></i>
  </div>
</div>

<style>
  .stage {
    position: absolute;
    top: 0;
    left: 50%;
    width: 390px;
    height: 520px;
    margin-left: -195px;
    pointer-events: none;
  }

  @media (min-width: 768px) {
    .stage {
      transform: scale(1.6);
      transform-origin: 50% 254px;
      mask-image: radial-gradient(circle at 50% 254px, #000 70px, transparent 150px);
      -webkit-mask-image: radial-gradient(circle at 50% 254px, #000 70px, transparent 150px);
    }
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .face {
    position: absolute;
    width: 96px;
    height: 96px;
    border-radius: 50%;
    background: #1f5eff;
    box-shadow: 0 0 70px rgb(31 94 255 / 0.35);
  }

  .face i {
    position: absolute;
    width: 12px;
    height: 21px;
    border-radius: 7px;
    background: #fff;
  }
</style>
