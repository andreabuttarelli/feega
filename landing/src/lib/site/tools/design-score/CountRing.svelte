<script lang="ts">
  import { onMount } from 'svelte';

  let { score, size = 200, label = 'design score' }: { score: number; size?: number; label?: string } = $props();

  const RADIUS = 86;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  const MAX_SCORE = 100;
  const SETTLE_MS = 1600;
  const GOOD_SCORE = 75;

  let shown = $state(0);

  const ease = (t: number) => 1 - Math.pow(1 - t, 4);
  const good = $derived(score >= GOOD_SCORE);
  const arc = $derived((CIRCUMFERENCE * shown) / MAX_SCORE);

  onMount(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown = score;
      return;
    }

    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / SETTLE_MS);
      shown = score * ease(t);
      if (t < 1) {
        frame = requestAnimationFrame(step);
      }
    });

    return () => cancelAnimationFrame(frame);
  });
</script>

<figure class="ring" style:width="{size}px" style:height="{size}px" aria-label={`${label} ${score} out of 100`}>
  <svg viewBox="0 0 200 200" aria-hidden="true">
    <circle cx="100" cy="100" r={RADIUS} fill="none" class="track" stroke-width="12" />
    <circle cx="100" cy="100" r={RADIUS} fill="none" class={`arc ${good ? 'good' : 'warm'}`} stroke-width="12" stroke-linecap="round" stroke-dasharray={`${arc} ${CIRCUMFERENCE}`} transform="rotate(-90 100 100)" />
  </svg>
  <figcaption>
    <span class={`num ${good ? 'good' : 'warm'}`}>{Math.round(shown)}</span>
    <span class="out">{label}</span>
  </figcaption>
</figure>

<style>
  .ring {
    position: relative;
    display: grid;
    place-items: center;
    margin: 0;
    border-radius: 50%;
    background: rgb(10 10 10 / 0.85);
    backdrop-filter: blur(6px);
  }

  svg,
  figcaption {
    grid-area: 1 / 1;
  }

  svg {
    width: 100%;
    height: 100%;
  }

  figcaption {
    display: grid;
    justify-items: center;
    line-height: 1;
  }

  .track {
    stroke: #22252d;
  }

  .arc.good {
    stroke: #2f6bff;
  }

  .arc.warm {
    stroke: #ff5100;
  }

  .num.good {
    color: #2f6bff;
  }

  .num.warm {
    color: #ff5100;
  }

  .num {
    font-size: 64px;
    font-weight: 600;
    letter-spacing: -0.05em;
    font-variant-numeric: tabular-nums;
  }

  .out {
    margin-top: 6px;
    color: rgb(255 255 255 / 0.55);
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
  }
</style>
