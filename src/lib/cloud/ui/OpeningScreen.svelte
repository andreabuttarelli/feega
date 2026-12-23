<script lang="ts">
  import { onMount } from 'svelte';
  import { DASHBOARD_PATH } from '$lib/settings/paths';
  import { progressOf, restoreMemory, saveMemory, type Memory, type Step } from '../../../../packages/opening-progress/src';
  import { WaveMood } from '../../../../packages/pixel-wave/src/wave';
  import PixelWave from './PixelWave.svelte';
  import { PIXELS, cellOf } from '../client/pixel-bar';

  type Props = { name: string; steps: Step[]; usable: boolean; leaveSafe: boolean; memoryKey: string };

  let { name, steps, usable, leaveSafe, memoryKey }: Props = $props();

  const TICK_MS = 250;
  const PERCENT_LIMIT = 100;

  const remembered = (): Memory | null => {
    try {
      return restoreMemory(sessionStorage.getItem(memoryKey), Date.now());
    } catch {
      return null;
    }
  };

  const remember = (memory: Memory) => {
    try {
      sessionStorage.setItem(memoryKey, saveMemory(memory));
    } catch {
      return;
    }
  };

  let memory: Memory | null = null;
  let nowMs = $state(Date.now());

  const progress = $derived.by(() => {
    const next = progressOf({ steps, nowMs, memory });
    memory = next.memory;

    return next;
  });

  $effect(() => {
    remember(progress.memory);
  });

  onMount(() => {
    memory = remembered();
    nowMs = Date.now();
    const timer = setInterval(() => (nowMs = Date.now()), TICK_MS);
    const page = document.documentElement;
    const before = page.style.background;
    page.style.background = '#0b0b0b';

    return () => {
      clearInterval(timer);
      page.style.background = before;
    };
  });
</script>

<section class="opening" data-testid="boot-starting" aria-label="Opening {name}">
  <PixelWave mood={usable ? WaveMood.Done : WaveMood.Waiting} />
  <a class="back" href={DASHBOARD_PATH} aria-label="Back to projects">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </a>

  <div class="body">
    <h1 data-testid="boot-name">opening {name}</h1>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.min(PERCENT_LIMIT, Math.floor(progress.fraction * PERCENT_LIMIT))} aria-label="Opening {name}" data-testid="boot-bar" data-fraction={progress.fraction.toFixed(3)}>
      {#each PIXELS as pixel (pixel.key)}
        <i class={cellOf(pixel, progress.fraction)} style:--column={pixel.column}></i>
      {/each}
    </div>
    <p class="line">
      <span data-testid="boot-phase" aria-live="polite">{progress.label}</span>
      {#if progress.percent !== null}<span class="percent" data-testid="boot-percent">{progress.percent}%</span>{/if}
    </p>
    {#if progress.note}<p class="note" data-testid="boot-note" role="status">{progress.note}</p>{/if}
  </div>

  <p class="leave" class:unsaid={!leaveSafe} data-testid="boot-leave">you can leave, it keeps going</p>
</section>

<style>
  .opening {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    overflow: hidden;
    background: #0b0b0b;
    color: #f1efe9;
    font-family: 'BDO Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
    letter-spacing: normal;
  }

  .back {
    position: absolute;
    top: calc(env(safe-area-inset-top) + 12px);
    left: 14px;
    z-index: 2;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: #1b1b1b;
    color: #f1efe9;
  }

  .back svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.9;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .body {
    position: relative;
    width: min(100%, 480px);
    margin: 0 auto;
    padding: 0 24px 22px;
  }

  h1 {
    margin: 0;
    font-family: inherit;
    font-size: 38px;
    font-weight: 500;
    line-height: 1;
    letter-spacing: -0.045em;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .bar {
    display: grid;
    grid-template-columns: repeat(34, 1fr);
    gap: 2px;
    margin: 26px 0 14px;
  }

  .bar i {
    aspect-ratio: 1;
    border-radius: 1px;
    background: #1e1e1e;
    transition: background-color 400ms ease-out;
  }

  .bar .low {
    background: #7a2d0a;
  }

  .bar .mid {
    background: #c94406;
  }

  .bar .full {
    background: #ff5100;
    animation: light 1.6s linear infinite;
    animation-delay: calc(var(--column) * 45ms);
  }

  .line {
    display: flex;
    justify-content: space-between;
    margin: 0;
    color: #a09b92;
    font-size: 16.5px;
  }

  .percent {
    color: #f1efe9;
    font-variant-numeric: tabular-nums;
  }

  .note {
    margin: 10px 0 0;
    color: #a09b92;
    font-size: 15px;
  }

  .leave {
    margin: 0;
    padding: 12px 24px calc(env(safe-area-inset-bottom) + 28px);
    text-align: center;
    color: #8b877f;
    font-size: 15.5px;
  }

  .leave.unsaid {
    visibility: hidden;
  }

  @keyframes light {
    0%,
    10% {
      background-color: #ff8a4d;
    }

    22%,
    100% {
      background-color: #ff5100;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bar .full {
      animation: none;
    }

    .bar i {
      transition: none;
    }
  }
</style>
