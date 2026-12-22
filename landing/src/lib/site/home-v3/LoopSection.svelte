<script lang="ts">
  import { onMount } from 'svelte';
  import RainBackdrop from './RainBackdrop.svelte';
  import { ramp, reveal } from './ramps';
  import { scopedTheme } from './real/scope-theme';
  import PersonaAvatar from '../../../../../inspect/src/webview/PersonaAvatar.svelte';
  import { Idle } from '../../../../../inspect/src/webview/avatar-motion';

  const theme = scopedTheme();
  const ENTER_SPAN = 0.85;
  let mounted = $state(false);
  let section: HTMLElement;

  onMount(() => {
    mounted = true;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      section.style.setProperty('--p', '1');
      return;
    }

    let frame = 0;

    const update = () => {
      frame = 0;
      const viewport = window.innerHeight;
      const top = section.getBoundingClientRect().top;
      const p = Math.min(1, Math.max(0, (viewport - top) / (viewport * ENTER_SPAN)));
      section.style.setProperty('--p', String(p));
    };

    const schedule = () => {
      if (!frame) {
        frame = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);

    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  });

  const PATHS = {
    click: 'm9 9 5 12 1.774-5.226L21 14ZM7.2 2.2 8 5.1M5.1 8l-2.9-.8M14 4.1 12 6M6 12l-1.9 2',
    alert: 'M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z',
    gauge: 'm12 14 4-4M3.34 19a10 10 0 1 1 17.32 0',
    plus: 'M5 12h14M12 5v14'
  } as const;

  type Icon = keyof typeof PATHS;

  type Card = { icon: Icon; title: string; label: string; body: string; agent: string; seed: string; tint: 'blue' | 'orange'; from: number; dashed: boolean };

  const COLOR = { blue: '#2f6bff', orange: '#ff5100' } as const;

  const CARDS: Card[] = [
    { icon: 'alert', title: 'broken flows', label: 'flow checks', body: 're-runs every flow on each change and fixes what breaks.', agent: 'qa agent', seed: 'qa-agent', tint: 'orange', from: 0.22, dashed: false },
    { icon: 'gauge', title: 'speed', label: 'page loading', body: 'watches load time and trims whatever slows a page down.', agent: 'perf agent', seed: 'perf-agent', tint: 'blue', from: 0.32, dashed: false },
    { icon: 'plus', title: 'pick your own loop', label: 'custom metric', body: 'choose a number to watch and let an agent work on it.', agent: 'your agent', seed: 'feega', tint: 'blue', from: 0.42, dashed: true }
  ];

  const DAILY_DOWNLOADS = [
    128, 146, 134, 151, 139, 148, 126, 144, 155, 137, 149, 142,
    188, 224, 258, 296, 312, 344, 338, 362, 371, 359, 379, 386
  ] as const;
  const BAR_COUNT = DAILY_DOWNLOADS.length;
  const FIRST_BAR_AT = 0.08;
  const BAR_STEP = 0.028;
  const FIX_BAR = 12;
  const MAX_DOWNLOADS = 400;

  const BARS = DAILY_DOWNLOADS.map((count, at) => ({
    value: count / MAX_DOWNLOADS,
    grow: ramp(FIRST_BAR_AT + at * BAR_STEP, 18),
    after: at >= FIX_BAR,
    at
  }));
  const FIXED_AT = FIRST_BAR_AT + FIX_BAR * BAR_STEP;
  const FIX_SHARE = `${(FIX_BAR / BAR_COUNT) * 100}%`;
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

<section class="stage rui" id="loop" data-hides-ask-ai aria-label="loop" bind:this={section}>
  <div class="pixel-sky" aria-hidden="true"><RainBackdrop /></div>
  <div class="inner">
    <header class="head">
      <h2>a team of agents that proactively improves your app</h2>
      <p>powered by any provider you use. they watch analytics, user flows, and speed, fix what hurts, and learn from what you keep.</p>
    </header>

    <div class="cards">
      <article class="card wide">
        <div class="copy">
          <div class="title-row">
            {@render ring('click', WIDE_RING, false, 'blue')}
            <div class="title-text">
              <h3>conversion</h3>
              <span class="label">user studies / analytics</span>
            </div>
          </div>
          <p>
            <span class="chip blue">{#if mounted}<PersonaAvatar seed="growth-agent" color={COLOR.blue} label="growth agent" size={16} idle={Idle.Alive} />{/if}growth agent</span>
            and
            <span class="chip orange">{#if mounted}<PersonaAvatar seed="feega" color={COLOR.orange} label="ux agent" size={16} idle={Idle.Alive} />{/if}ux agent</span>
            read drop-offs and simulated user sessions, ship the fix, and learn from what you keep.
          </p>
        </div>

        <div class="metric" style="--marker: {MARKER}; --before: {BEFORE}; --after: {AFTER}; --delta: {DELTA}; --fix-x: {FIX_SHARE}">
          <div class="figure">
            <span class="big"><b class="was">142</b><b class="now">386</b></span>
            <span class="unit">
              <span class="label">daily downloads</span>
              <span class="delta">▲ +172%</span>
            </span>
          </div>

          <div class="bars" role="img" aria-label="daily downloads rising from 142 to 386 after agent fix">
            <span class="gridlines" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="fix-line" aria-hidden="true"><em>PR #143</em></span>
            {#each BARS as bar (bar.at)}
              <i class="bar" class:after={bar.after} style="--v: {bar.value}; --g: {bar.grow}"></i>
            {/each}
            <span class="marker"><em>now</em></span>
          </div>

          <div class="axis"><span>24 days ago</span><span>fix shipped</span><span>today</span></div>
        </div>
      </article>

      <div class="row">
        {#each CARDS as card (card.title)}
          <article class="card" class:dashed-card={card.dashed}>
            {@render ring(card.icon, reveal(card.from, 0.5), card.dashed, card.tint)}
            <div class="text">
              <h3>{card.title}</h3>
              <span class="label {card.tint}">{card.label}</span>
              <p><span class="chip {card.tint}">{#if mounted}<PersonaAvatar seed={card.seed} color={COLOR[card.tint]} label={card.agent} size={16} idle={Idle.Alive} />{/if}{card.agent}</span> {card.body}</p>
            </div>
          </article>
        {/each}
      </div>
    </div>
  </div>
</section>

<style>
  .stage {
    --p: 0;
    --blue: #2f6bff;
    --orange: #ff5100;
    position: relative;
    height: auto;
    padding: 136px 0 72px;
    box-sizing: border-box;
    overflow: hidden;
    background-color: #202020;
    background-image: radial-gradient(rgba(240, 238, 233, 0.09) 1.25px, transparent 1.25px);
    background-size: 28px 28px;
    color: var(--site-ink);
    font-family: var(--sx-font);
  }

  .pixel-sky {
    position: absolute;
    inset: 0 0 auto;
    height: 124px;
    overflow: hidden;
    pointer-events: none;
  }

  .inner {
    position: relative;
    z-index: 1;
    display: grid;
    gap: 28px;
    width: min(100% - 40px, var(--site-max));
    margin: 0 auto;
  }

  .head {
    display: grid;
    gap: 10px;
    max-width: 64ch;
  }

  h2 {
    margin: 0;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.04;
    font-size: 26px;
    color: var(--site-ink);
    text-wrap: balance;
  }

  .head p {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.45;
    letter-spacing: -0.01em;
    color: color-mix(in srgb, var(--site-ink) 65%, transparent);
  }

  .cards {
    display: grid;
    gap: 12px;
  }

  .card {
    display: grid;
    gap: 10px;
    padding: 18px;
    border-radius: 16px;
    background: #111;
  }

  .dashed-card {
    background: #171717;
  }

  .row {
    display: grid;
    gap: 12px;
  }

  .row .card {
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 14px;
    padding: 14px 16px;
  }

  .text {
    display: grid;
    gap: 5px;
  }

  h3 {
    margin: 0;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.08;
    font-size: 20px;
    color: var(--site-ink);
  }

  .label {
    font-size: 11px;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.5);
  }

  .label.blue {
    color: #5b8dff;
  }

  .label.orange {
    color: #ff6230;
  }

  .wide .copy .label {
    color: #5b8dff;
  }

  p {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.45;
    letter-spacing: -0.01em;
    color: color-mix(in srgb, var(--site-ink) 65%, transparent);
  }

  .row p {
    display: none;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 9px 2px 3px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.4;
    vertical-align: -2px;
    color: #fff;
  }

  .chip.blue {
    border: 1px solid color-mix(in srgb, var(--blue) 45%, transparent);
    background: color-mix(in srgb, var(--blue) 28%, transparent);
  }

  .chip.orange {
    border: 1px solid color-mix(in srgb, var(--orange) 45%, transparent);
    background: color-mix(in srgb, var(--orange) 28%, transparent);
  }

  .ring {
    position: relative;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
  }

  .ring svg:first-child {
    width: 100%;
    height: 100%;
  }

  .ring svg {
    grid-area: 1 / 1;
  }

  .ring .track {
    fill: none;
    stroke: rgba(255, 255, 255, 0.1);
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
    stroke: rgba(255, 255, 255, 0.28);
  }

  .glyph {
    color: #fff;
  }

  .metric {
    display: grid;
    gap: 12px;
  }

  .figure {
    display: flex;
    align-items: flex-end;
    gap: 16px;
  }

  .big {
    position: relative;
    display: inline-grid;
    font-size: 48px;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.05em;
    line-height: 0.92;
    color: var(--site-ink);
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
    padding-bottom: 4px;
  }

  .delta {
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    color: #5b8dff;
    opacity: var(--delta);
  }

  .bars {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: 4px;
    height: 76px;
    padding-bottom: 2px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  }

  .gridlines {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    pointer-events: none;
  }

  .gridlines i {
    display: block;
    width: 100%;
    border-top: 1px dashed rgba(255, 255, 255, 0.08);
  }

  .fix-line {
    position: absolute;
    top: 0;
    bottom: 0;
    left: var(--fix-x);
    z-index: 2;
    border-left: 1px dashed rgba(255, 81, 0, 0.75);
    opacity: var(--after);
    pointer-events: none;
  }

  .fix-line em {
    position: absolute;
    top: -18px;
    left: 5px;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(255, 81, 0, 0.18);
    color: #ff8a57;
    font-style: normal;
    font-size: 9.5px;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }

  .bars .bar {
    position: relative;
    z-index: 1;
    flex: 1;
    height: calc(var(--v) * var(--g) * 100%);
    border-radius: 3px 3px 0 0;
    background: rgba(255, 255, 255, 0.22);
  }

  .bars .bar.after {
    background: linear-gradient(180deg, #4a83ff 0%, #2457d6 100%);
  }

  .marker {
    position: absolute;
    top: 0;
    bottom: 0;
    left: calc(var(--marker) * 100%);
    z-index: 3;
    width: 2px;
    background: var(--orange);
  }

  .marker em {
    position: absolute;
    top: -17px;
    right: 6px;
    font-style: normal;
    font-size: 9.5px;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #ff6230;
  }

  .axis {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.4);
  }

  @media (max-width: 899px) {
    .wide {
      gap: 24px;
    }

    .copy {
      display: grid;
      align-content: start;
      gap: 16px;
    }

    .title-row {
      display: grid;
      grid-template-columns: auto 1fr;
      align-items: center;
      gap: 14px;
    }

    .title-text {
      display: grid;
      gap: 8px;
    }

    .metric {
      gap: 18px;
    }

    .text {
      gap: 8px;
    }
  }

  @media (min-width: 810px) {
    .inner {
      width: min(100% - 48px, var(--site-max));
    }
  }

  @media (min-width: 900px) {
    .title-row,
    .title-text {
      display: contents;
    }

    .stage {
      padding: 204px 0 112px;
    }

    .pixel-sky {
      height: 184px;
    }

    .inner {
      gap: 40px;
    }

    .head {
      gap: 12px;
    }

    h2 {
      font-size: clamp(34px, 4vw, 48px);
    }

    .head p {
      font-size: 18px;
    }

    .cards {
      gap: 16px;
    }

    .card {
      gap: 12px;
      padding: 28px;
      border-radius: 16px;
    }

    .wide {
      grid-template-columns: 1fr 1fr;
      align-items: center;
      gap: 48px;
    }

    .copy {
      display: grid;
      align-content: start;
      gap: 10px;
    }

    .copy p {
      margin-top: 4px;
      max-width: 44ch;
    }

    .row {
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
    }

    .row .card {
      grid-template-columns: 1fr;
      align-items: start;
      gap: 14px;
      padding: 26px;
    }

    .row p {
      display: block;
      margin-top: 4px;
    }

    .ring {
      width: 56px;
      height: 56px;
    }

    h3 {
      font-size: 26px;
    }

    .big {
      font-size: 84px;
    }

    .bars {
      height: 128px;
    }
  }

  @media (min-width: 1200px) {
    .inner {
      width: min(100% - 64px, var(--site-max));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .stage {
      --p: 1;
    }
  }
</style>
