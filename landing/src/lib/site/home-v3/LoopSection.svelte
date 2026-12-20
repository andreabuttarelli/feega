<script lang="ts">
  import Scene from './Scene.svelte';
  import { ramp, reveal } from './ramps';
  import { scopedTheme } from './real/scope-theme';

  const theme = scopedTheme();

  const PATHS = {
    click: 'm9 9 5 12 1.774-5.226L21 14ZM7.2 2.2 8 5.1M5.1 8l-2.9-.8M14 4.1 12 6M6 12l-1.9 2',
    alert: 'M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z',
    gauge: 'm12 14 4-4M3.34 19a10 10 0 1 1 17.32 0',
    plus: 'M5 12h14M12 5v14'
  } as const;

  type Icon = keyof typeof PATHS;

  type Card = { icon: Icon; title: string; label: string; body: string; agent: string; tint: 'blue' | 'orange'; from: number; dashed: boolean };

  const CARDS: Card[] = [
    { icon: 'alert', title: 'broken flows', label: 'flow checks', body: 're-runs every flow on each change and fixes what breaks.', agent: 'codex', tint: 'orange', from: 0.22, dashed: false },
    { icon: 'gauge', title: 'speed', label: 'page loading', body: 'watches load time and trims whatever slows a page down.', agent: 'claude', tint: 'blue', from: 0.32, dashed: false },
    { icon: 'plus', title: 'pick your own loop', label: 'custom metric', body: 'choose a number to watch and let an agent work on it.', agent: 'claude', tint: 'blue', from: 0.42, dashed: true }
  ];

  const BAR_COUNT = 24;
  const FIRST_BAR_AT = 0.1;
  const BAR_STEP = 0.03;
  const FIX_BAR = 13;
  const DROP_BAR = 15;
  const MAX_CLICKS = 3;

  const clicksAt = (i: number): number => (i < FIX_BAR ? 3 : i < DROP_BAR ? 2 : 1);

  const BARS = Array.from({ length: BAR_COUNT }, (_, i) => ({ value: clicksAt(i) / MAX_CLICKS, grow: ramp(FIRST_BAR_AT + i * BAR_STEP, 18), at: i }));
  const FIXED_AT = FIRST_BAR_AT + FIX_BAR * BAR_STEP;
  const MARKER = `clamp(0, calc((var(--p) - ${FIRST_BAR_AT}) / ${(BAR_COUNT - 1) * BAR_STEP}), 1)`;
  const WIDE_RING = reveal(0.06, 0.6);
  const BEFORE = ramp(FIXED_AT, -30);
  const AFTER = ramp(FIXED_AT, 30);
  const DELTA = ramp(FIXED_AT + 0.07, 20);
</script>

<svelte:head>
  {@html `<style data-real-ui>${theme}</style>`}
</svelte:head>

{#snippet ring(icon: Icon, progress: string, dashed: boolean, tint: string)}
  <span class="ring {tint}" class:dashed style="--r: {progress}" aria-hidden="true">
    <svg viewBox="0 0 56 56" width="56" height="56">
      <circle class="track" cx="28" cy="28" r="25" />
      {#if !dashed}
        <circle class="arc" cx="28" cy="28" r="25" pathLength="1" />
      {/if}
    </svg>
    <svg class="glyph" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={PATHS[icon]} /></svg>
  </span>
{/snippet}

<Scene id="loop" label="loop" height={300}>
  <div class="stage rui">
    <header class="head">
      <h2>agents that get better every day.</h2>
      <p>they read your analytics and user studies, fix what hurts, and learn from what you keep.</p>
    </header>

    <div class="cards">
      <article class="card wide">
        <div class="copy">
          {@render ring('click', WIDE_RING, false, 'blue')}
          <h3>conversion</h3>
          <span class="label">user studies / analytics</span>
          <p><span class="chip blue">claude</span> and <span class="chip orange">codex</span> read drop-offs and simulated user sessions, ship the fix, and learn from what you keep.</p>
        </div>

        <div class="metric" style="--marker: {MARKER}; --before: {BEFORE}; --after: {AFTER}; --delta: {DELTA}">
          <div class="figure">
            <span class="big"><b class="was">3</b><b class="now">1</b></span>
            <span class="unit">
              <span class="label">clicks to download</span>
              <span class="delta">▼ -66%</span>
            </span>
          </div>

          <div class="bars" role="img" aria-label="clicks to download falling from 3 to 1">
            {#each BARS as bar (bar.at)}
              <i style="--v: {bar.value}; --g: {bar.grow}"></i>
            {/each}
            <span class="marker"><em>now</em></span>
          </div>

          <div class="axis"><span>3 days ago</span><span>current</span></div>
        </div>
      </article>

      <div class="row">
        {#each CARDS as card (card.title)}
          <article class="card">
            {@render ring(card.icon, reveal(card.from, 0.5), card.dashed, card.tint)}
            <div class="text">
              <h3>{card.title}</h3>
              <span class="label {card.tint}">{card.label}</span>
              <p><span class="chip {card.tint}">{card.agent}</span> {card.body}</p>
            </div>
          </article>
        {/each}
      </div>
    </div>
  </div>
</Scene>

<style>
  .stage {
    --blue: #2f6bff;
    --orange: #ff4000;
    position: absolute;
    inset: 0;
    background-color: #0a0a0a;
    background-image: radial-gradient(rgba(255, 255, 255, 0.07) 1.5px, transparent 1.5px);
    background-size: 28px 28px;
    color: var(--ui-text);
    font-family: var(--sx-font);
  }

  .head {
    position: absolute;
    top: 84px;
    left: var(--gutter);
    right: var(--gutter);
    display: grid;
    gap: 6px;
    max-width: 62ch;
  }

  h2 {
    margin: 0;
    font-weight: 600;
    letter-spacing: -0.04em;
    font-size: 19px;
    color: #fff;
  }

  .head p {
    margin: 0;
    font-size: 14px;
    letter-spacing: -0.01em;
    color: var(--ui-text-2);
  }

  .cards {
    position: absolute;
    inset: 176px var(--gutter) 24px;
    display: grid;
    align-content: center;
    gap: 12px;
  }

  .card {
    display: grid;
    gap: 8px;
    padding: 18px;
    border-radius: 20px;
    background: var(--ui-input);
  }

  .row {
    display: grid;
    gap: 12px;
  }

  .row .card {
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 14px;
    padding: 12px 16px;
  }

  .text {
    display: grid;
    gap: 4px;
  }

  h3 {
    margin: 0;
    font-weight: 500;
    letter-spacing: -0.03em;
    font-size: 19px;
    color: #fff;
  }

  .label {
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 11px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ui-text-2);
  }

  .label.blue {
    color: var(--blue);
  }

  .label.orange {
    color: var(--orange);
  }

  .wide .copy > .label {
    color: var(--blue);
  }

  p {
    margin: 0;
    font-size: 14px;
    line-height: 1.35;
    letter-spacing: -0.01em;
    color: var(--ui-text-2);
  }

  .row p {
    display: none;
  }

  .chip {
    display: inline-block;
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 12px;
    line-height: 1.5;
    color: #fff;
  }

  .chip.blue {
    background: color-mix(in srgb, var(--blue) 35%, transparent);
  }

  .chip.orange {
    background: color-mix(in srgb, var(--orange) 35%, transparent);
  }

  .ring {
    position: relative;
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
  }

  .ring svg {
    grid-area: 1 / 1;
  }

  .ring .track {
    fill: none;
    stroke: rgba(255, 255, 255, 0.12);
    stroke-width: 3;
  }

  .ring .arc {
    fill: none;
    stroke: var(--blue);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-dasharray: 1;
    stroke-dashoffset: calc(1 - var(--r));
    transform: rotate(-90deg);
    transform-origin: 28px 28px;
  }

  .ring.orange .arc {
    stroke: var(--orange);
  }

  .ring.dashed .track {
    stroke-dasharray: 4 5;
    stroke: rgba(255, 255, 255, 0.3);
  }

  .glyph {
    color: #fff;
  }

  .metric {
    display: grid;
    gap: 10px;
  }

  .figure {
    display: flex;
    align-items: baseline;
    gap: 14px;
  }

  .big {
    position: relative;
    display: inline-grid;
    font-size: 64px;
    font-weight: 500;
    letter-spacing: -0.05em;
    line-height: 1;
    color: #fff;
  }

  .big b {
    grid-area: 1 / 1;
    font-weight: inherit;
  }

  .was {
    opacity: var(--before);
  }

  .now {
    opacity: var(--after);
  }

  .unit {
    display: grid;
    gap: 4px;
  }

  .delta {
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 13px;
    color: var(--blue);
    opacity: var(--delta);
  }

  .bars {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: 4px;
    height: 84px;
  }

  .bars i {
    flex: 1;
    height: calc(var(--v) * var(--g) * 100%);
    border-radius: 3px 3px 0 0;
    background: var(--blue);
  }

  .marker {
    position: absolute;
    top: 0;
    bottom: 0;
    left: calc(var(--marker) * 100%);
    width: 2px;
    background: var(--orange);
  }

  .marker em {
    position: absolute;
    top: -2px;
    right: 6px;
    font-style: normal;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 10px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--orange);
  }

  .axis {
    display: flex;
    justify-content: space-between;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 10px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ui-text-3);
  }

  @media (min-width: 900px) {
    h2 {
      font-size: 26px;
    }

    .head p {
      font-size: 17px;
    }

    .cards {
      inset: 190px var(--gutter) 40px;
      gap: 16px;
    }

    .card {
      padding: 28px;
      border-radius: 24px;
    }

    .wide {
      grid-template-columns: 1fr 1fr;
      gap: 48px;
    }

    .copy {
      display: grid;
      align-content: start;
      gap: 10px;
    }

    .row {
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
    }

    .row .card {
      grid-template-columns: 1fr;
      align-items: start;
      gap: 10px;
      padding: 24px;
    }

    .row p {
      display: block;
    }

    h3 {
      font-size: 28px;
    }

    .big {
      font-size: 88px;
    }

    .bars {
      height: 120px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .stage {
      --p: 1;
    }
  }
</style>
