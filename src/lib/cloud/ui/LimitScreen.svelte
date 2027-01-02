<script lang="ts">
  import { onMount } from 'svelte';
  import { FULL_REACH, Surface, screenOf, type LimitPayload } from '../../../../packages/cloud-limit/src';
  import { WaveMood } from '../../../../packages/pixel-wave/src/wave';
  import { PIXELS, cellOf } from '../../../../packages/opening-progress/src';
  import PixelWave from './PixelWave.svelte';

  type Props = { payload: LimitPayload; onstop: (projectId: string) => void };

  const BILLING_PATH = '/app/settings/billing';
  const PROJECTS_PATH = '/app/projects';
  const COMPUTER_URL = 'https://docs.feega.app/getting-started/quick-start/';
  const PERCENT = 100;

  let { payload, onstop }: Props = $props();

  let nowMs = $state(0);
  const screen = $derived(screenOf({ payload, surface: Surface.Web, nowMs }));

  onMount(() => {
    nowMs = Date.now();
    const page = document.documentElement;
    const before = page.style.background;
    page.style.background = '#0b0b0b';

    return () => {
      page.style.background = before;
    };
  });
</script>

<section class="limit" data-testid="limit-screen" data-limit={screen.limit}>
  <a class="back" href={PROJECTS_PATH} aria-label="Back to projects">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </a>

  <div class="block">
    <div class="crown"><PixelWave mood={WaveMood.Done} /></div>

    <div class="body">
      <h1 data-testid="limit-title">{screen.title}</h1>
      <p class="lead">{screen.lead}</p>

      {#if screen.bar}
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(screen.bar.fraction * PERCENT)} aria-label={screen.bar.label} data-testid="limit-bar">
          {#each PIXELS as pixel (pixel.key)}
            <i class={cellOf(pixel, screen.bar.fraction * FULL_REACH)}></i>
          {/each}
        </div>
        <p class="line" data-testid="limit-used">{screen.bar.label}</p>
      {/if}

      {#if screen.frees}<p class="frees" data-testid="limit-frees">{screen.frees}</p>{/if}

      {#if screen.rows.length}
        <div class="rows" data-testid="limit-top">
          {#if screen.rowsTitle}<p class="heading">{screen.rowsTitle}</p>{/if}
          {#each screen.rows as row (row.name)}
            <div class="row">
              <span class="fill" style:width="{row.fraction * PERCENT}%"></span>
              <span class="name">{row.name}</span>
              <span class="time">{row.time}</span>
            </div>
          {/each}
          {#if screen.more}<p class="more">{screen.more}</p>{/if}
        </div>
      {/if}

      {#if screen.running.length}
        <ul class="running" data-testid="limit-running">
          {#each screen.running as machine (machine.projectId)}
            <li>
              <span>{machine.name}</span>
              <button type="button" class="stop" onclick={() => onstop(machine.projectId)}>Stop</button>
            </li>
          {/each}
        </ul>
      {/if}

      <div class="actions">
        {#if screen.offer}
          <a class="buy" href={BILLING_PATH} data-testid="limit-offer">{screen.offer.label}</a>
          <p class="gives">{[screen.offer.price, screen.offer.gives].filter(Boolean).join(', ')}</p>
        {/if}
        {#if screen.ask}<p class="note" data-testid="limit-ask">{screen.ask}</p>{/if}
        {#if screen.support}<p class="note" data-testid="limit-support">{screen.support}</p>{/if}

        {#if screen.computer}
          <a class="quiet" href={COMPUTER_URL} target="_blank" rel="noopener">{screen.computer.label}</a>
          <p class="gives">{screen.computer.note}</p>
        {/if}
      </div>
    </div>
  </div>
</section>

<style>
  .limit {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    flex-direction: column;
    justify-content: center;
    overflow-y: auto;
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

  .block {
    margin: auto 0;
    padding: 56px 0 calc(env(safe-area-inset-bottom) + 20px);
  }

  .crown {
    position: relative;
    height: 120px;
  }

  .crown :global(.stage) {
    top: -194px;
    transform: scale(0.5);
    transform-origin: 50% 254px;
    mask-image: radial-gradient(circle at 50% 254px, #000 70px, transparent 190px);
    -webkit-mask-image: radial-gradient(circle at 50% 254px, #000 70px, transparent 190px);
  }

  .body {
    width: min(100%, 480px);
    margin: 0 auto;
    padding: 0 24px;
  }

  h1 {
    margin: 0;
    font-family: inherit;
    font-size: 34px;
    font-weight: 500;
    line-height: 1.04;
    letter-spacing: -0.045em;
    text-align: center;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }

  .lead {
    margin: 14px 0 0;
    text-align: center;
    color: #a09b92;
    font-size: 16.5px;
    line-height: 1.4;
    text-wrap: balance;
  }

  .bar {
    display: grid;
    grid-template-columns: repeat(34, 1fr);
    gap: 2px;
    margin: 20px 0 10px;
  }

  .bar i {
    aspect-ratio: 1;
    border-radius: 1px;
    background: #1e1e1e;
  }

  .bar .low {
    background: #7a2d0a;
  }

  .bar .mid {
    background: #c94406;
  }

  .bar .full {
    background: #ff5100;
  }

  .line {
    display: flex;
    justify-content: space-between;
    margin: 0;
    color: #f1efe9;
    font-size: 16.5px;
    font-variant-numeric: tabular-nums;
  }

  .frees {
    margin: 6px 0 0;
    color: #a09b92;
    font-size: 15px;
  }

  .rows {
    margin-top: 16px;
    display: grid;
    gap: 6px;
  }

  .heading {
    margin: 0 0 2px;
    color: #8b877f;
    font-size: 14px;
  }

  .row {
    position: relative;
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: 40px;
    padding: 0 12px;
    border-radius: 10px;
    background: #121212;
    overflow: hidden;
    font-size: 15.5px;
  }

  .fill {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 3px;
    background: #7a2d0a;
  }

  .name,
  .time {
    position: relative;
  }

  .time {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 14px;
    color: #f1efe9;
  }

  .more {
    margin: 2px 0 0;
    color: #8b877f;
    font-size: 14px;
  }

  .running {
    margin: 20px 0 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 8px;
  }

  .running li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 52px;
    padding: 0 8px 0 16px;
    border-radius: 14px;
    background: #161616;
    font-size: 16px;
  }

  .stop {
    min-height: 44px;
    min-width: 72px;
    border: 0;
    border-radius: 12px;
    background: #242424;
    color: #f1efe9;
    font: inherit;
    cursor: pointer;
  }

  .actions {
    display: grid;
    gap: 8px;
    margin-top: 20px;
  }

  .buy {
    display: grid;
    place-items: center;
    min-height: 52px;
    border-radius: 14px;
    background: #ff5100;
    color: #fff;
    font-size: 17px;
    font-weight: 500;
    text-decoration: none;
  }

  .quiet {
    display: grid;
    place-items: center;
    min-height: 48px;
    margin-top: 8px;
    border-radius: 14px;
    background: #1b1b1b;
    color: #f1efe9;
    font-size: 16px;
    text-decoration: none;
  }

  .gives,
  .note {
    margin: 0;
    text-align: center;
    color: #8b877f;
    font-size: 14.5px;
    text-wrap: balance;
  }
</style>
