<script lang="ts">
  import { onMount } from 'svelte';

  const PIXEL_DESKTOP = 6;
  const PIXEL_MOBILE = 5;
  const DESKTOP_MIN_WIDTH = 900;
  const STEP_MS = 64;
  const SEED = 31;
  const DEEP = '#001a66';
  const NAVY = '#0038a8';
  const BLUE = '#004dff';
  const ORANGE = '#ff5100';
  const AMBER = '#ff8a3d';
  const WHITE = '#f0eee9';
  const TAIL_COLORS = [ORANGE, AMBER, BLUE, NAVY, DEEP];

  const BAYER = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5]
  ];

  const hash = (x: number, y: number, seed: number): number => {
    let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(seed + 3266489917, 374761393);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  const ramp = (colors: readonly string[], t: number, x: number, y: number): string => {
    const clamped = Math.min(Math.max(t, 0), 0.9999);
    const scaled = clamped * (colors.length - 1);
    const index = Math.floor(scaled);
    const threshold = (BAYER[y & 3][x & 3] + 0.5) / 16;
    return scaled - index > threshold ? colors[index + 1] : colors[index];
  };

  let canvas: HTMLCanvasElement;

  onMount(() => {
    const parent = canvas.parentElement!;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cols = 0;
    let rows = 0;
    let step = 0;
    let visible = true;
    let raf = 0;
    let lastAt = 0;

    const size = (): void => {
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      if (width === 0 || height === 0) {
        return;
      }

      const pixel = width >= DESKTOP_MIN_WIDTH ? PIXEL_DESKTOP : PIXEL_MOBILE;
      cols = Math.ceil(width / pixel);
      rows = Math.ceil(height / pixel);
      canvas.width = cols;
      canvas.height = rows;
      canvas.style.width = `${cols * pixel}px`;
      canvas.style.height = `${rows * pixel}px`;
    };

    const draw = (frame: number): void => {
      if (cols === 0 || rows === 0) {
        size();
      }
      if (cols === 0 || rows === 0) {
        return;
      }

      ctx.clearRect(0, 0, cols, rows);

      for (let x = 0; x < cols; x++) {
        if (hash(x, 4, SEED) < 0.42) {
          continue;
        }

        const speed = 0.45 + hash(x, 0, SEED) * 0.9;
        const reach = rows * (0.45 + hash(x, 3, SEED) * 0.5);
        const tail = 5 + hash(x, 2, SEED) * 12;
        const span = reach + tail;
        const head = (hash(x, 1, SEED) * span + frame * speed) % span;
        const start = Math.max(0, Math.floor(head - tail));
        const end = Math.min(rows - 1, Math.floor(Math.min(head, reach)));

        for (let y = start; y <= end; y++) {
          const behind = head - y;
          const fade = Math.max(0, (y / reach - 0.52) / 0.48);
          if (fade > 0 && hash(x, y, SEED + 7) < fade * fade) {
            continue;
          }

          ctx.fillStyle = behind < 1 && y < reach - 2 ? WHITE : ramp(TAIL_COLORS, behind / tail + fade * 0.45, x, y);
          ctx.fillRect(x, y, 1, 1);
        }
      }
    };

    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      if (now - lastAt < STEP_MS) {
        return;
      }

      lastAt = now;
      step += 1;
      draw(step);
    };

    const resize = new ResizeObserver(() => {
      size();
      draw(step);
    });
    resize.observe(parent);
    size();
    draw(0);

    if (reduced) {
      return () => resize.disconnect();
    }

    const watch = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === visible) {
        return;
      }

      visible = entry.isIntersecting;
      if (!visible) {
        cancelAnimationFrame(raf);
        return;
      }

      lastAt = 0;
      raf = requestAnimationFrame(tick);
    });
    watch.observe(parent);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
      resize.disconnect();
    };
  });
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
  canvas {
    position: absolute;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
    image-rendering: pixelated;
    pointer-events: none;
  }
</style>
