<script lang="ts">
  import { onMount } from 'svelte';
  import { Surface, Tail, screenOf, type LimitPayload } from '../../../../packages/cloud-limit/src';
  import { PIXELS, cellOf } from '../client/pixel-bar';

  type Props = { payload: LimitPayload; onstop: (projectId: string) => void };

  const BILLING_PATH = '/app/settings/billing';
  const DASHBOARD_PATH = '/app';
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
  <a class="back" href={DASHBOARD_PATH} aria-label="Back to projects">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </a>

  <div class="body">
    <h1 data-testid="limit-title">{screen.title}</h1>
    <p class="lead">{screen.lead}</p>

    {#if screen.bar}
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(screen.bar.fraction * PERCENT)} aria-label={screen.bar.label} data-testid="limit-bar">
        {#each PIXELS as pixel (pixel.key)}
          <i class={cellOf(pixel, screen.bar.fraction)}></i>
        {/each}
      </div>
      <p class="line" data-testid="limit-used">{screen.bar.label}</p>
    {/if}

    {#if screen.top}<p class="note" data-testid="limit-top">{screen.top}</p>{/if}
    {#if screen.frees}<p class="frees" data-testid="limit-frees">{screen.frees}</p>{/if}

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
        <p class="gives">{screen.offer.gives}</p>
      {/if}
      {#if screen.ask}<p class="note" data-testid="limit-ask">{screen.ask}</p>{/if}
      {#if screen.support}<p class="note" data-testid="limit-support">{screen.support}</p>{/if}

      {#each screen.tail as tail (tail)}
        {#if tail === Tail.OpenOnComputer}
          <a class="plain" href={COMPUTER_URL} target="_blank" rel="noopener">Open on your computer</a>
        {:else}
          <a class="plain" href={DASHBOARD_PATH}>Back to projects</a>
        {/if}
      {/each}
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
    justify-content: flex-end;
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
    width: min(100%, 480px);
    margin: 0 auto;
    padding: 72px 24px calc(env(safe-area-inset-bottom) + 24px);
  }

  h1 {
    margin: 0;
    font-family: inherit;
    font-size: 38px;
    font-weight: 500;
    line-height: 1.02;
    letter-spacing: -0.045em;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .lead {
    margin: 14px 0 0;
    text-align: center;
    color: #a09b92;
    font-size: 16.5px;
    line-height: 1.4;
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
    margin: 0;
    color: #f1efe9;
    font-size: 16.5px;
    font-variant-numeric: tabular-nums;
  }

  .note,
  .frees,
  .gives {
    margin: 10px 0 0;
    color: #a09b92;
    font-size: 15px;
  }

  .frees {
    color: #f1efe9;
  }

  .gives {
    text-align: center;
    margin: 4px 0 8px;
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
    margin-top: 24px;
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

  .plain {
    display: grid;
    place-items: center;
    min-height: 48px;
    color: #a09b92;
    font-size: 16px;
    text-decoration: none;
  }
</style>
