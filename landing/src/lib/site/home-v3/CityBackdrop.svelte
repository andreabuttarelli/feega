<script lang="ts">
  import { onMount } from 'svelte';
  import { buildSkyline, cityCycleCell, type Skyline } from './city-cycle';

  const PIXEL_DESKTOP = 6;
  const PIXEL_MOBILE = 5;
  const DESKTOP_MIN_WIDTH = 900;
  const STEP_MS = 100;
  const CYCLE_SECONDS = 32;
  const START_PHASE = 0.7;

  let canvas: HTMLCanvasElement;

  onMount(() => {
    const parent = canvas.parentElement!;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let skyline: Skyline | null = null;
    let image: ImageData | null = null;
    let phase = START_PHASE;
    let visible = true;
    let raf = 0;
    let lastAt = 0;

    const resize = (): void => {
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      if (width === 0 || height === 0) {
        return;
      }

      const pixel = width >= DESKTOP_MIN_WIDTH ? PIXEL_DESKTOP : PIXEL_MOBILE;
      const cols = Math.ceil(width / pixel);
      const rows = Math.ceil(height / pixel);

      if (skyline && skyline.cols === cols && skyline.rows === rows) {
        return;
      }

      skyline = buildSkyline({ cols, rows });
      canvas.width = cols;
      canvas.height = rows;
      canvas.style.width = `${cols * pixel}px`;
      canvas.style.height = `${rows * pixel}px`;
      image = ctx.createImageData(cols, rows);
    };

    const draw = (current: number): void => {
      if (!skyline || !image) {
        resize();
      }
      if (!skyline || !image) {
        return;
      }

      const { cols, rows } = skyline;
      const cell = cityCycleCell(skyline, current);
      const data = image.data;
      let offset = 0;

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const rgb = cell(x, y);
          data[offset] = rgb[0];
          data[offset + 1] = rgb[1];
          data[offset + 2] = rgb[2];
          data[offset + 3] = 255;
          offset += 4;
        }
      }

      ctx.putImageData(image, 0, 0);
    };

    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      if (lastAt !== 0 && now - lastAt < STEP_MS) {
        return;
      }

      if (lastAt !== 0) {
        phase += (now - lastAt) / 1000 / CYCLE_SECONDS;
      }

      lastAt = now;
      draw(phase);
    };

    const watchSize = new ResizeObserver(() => {
      resize();
      draw(phase);
    });
    watchSize.observe(parent);
    resize();
    draw(phase);

    if (reduced) {
      return () => watchSize.disconnect();
    }

    const watchVisible = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === visible) {
        return;
      }

      visible = entry.isIntersecting;
      if (!visible) {
        cancelAnimationFrame(raf);
        lastAt = 0;
        return;
      }

      raf = requestAnimationFrame(tick);
    });
    watchVisible.observe(parent);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      watchVisible.disconnect();
      watchSize.disconnect();
    };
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
