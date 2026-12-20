<script lang="ts">
  import Scene from './Scene.svelte';
  import { ramp, window_ } from './ramps';
  import ClicksCard from './real/ClicksCard.svelte';
  import Cursor from './Cursor.svelte';

  const FLOW_MAP = '/site/hero/flows.webp';

  type Screen = { name: string; size: number; x: number; y: number };

  const SCREENS: readonly Screen[] = [
    { name: '/agencies', size: 505.3, x: 21.1, y: 20.1 },
    { name: '/pricing', size: 504.2, x: 51.9, y: 20.1 },
    { name: '/download', size: 504.2, x: 51.9, y: 52.6 },
    { name: '/thanks', size: 505.3, x: 21.1, y: 52.6 },
    { name: '/changelog', size: 505.3, x: 82.8, y: 52.6 },
    { name: '/templates', size: 504.2, x: 51.9, y: 85.2 }
  ];

  const STUCK_INDEX = 2;
  const BROKEN_INDEX = 4;
  const STEP_X = 380;
  const CARD_W = 320;
  const CARD_H = 200;
  const FIRST_X = 80;
  const MID_Y = 280;
  const WOBBLE = 30;

  const centre = (i: number) => ({ x: FIRST_X + CARD_W / 2 + i * STEP_X, y: MID_Y + (i % 2 ? WOBBLE : -WOBBLE) });

  const PATH = SCREENS.map((_, i) => `${i === 0 ? 'M' : 'L'} ${centre(i).x} ${centre(i).y}`).join(' ');
  const TRACK_W = FIRST_X * 2 + CARD_W + (SCREENS.length - 1) * STEP_X;
  const STUCK_SHARE = `${(STUCK_INDEX / (SCREENS.length - 1)) * 100}%`;
  const STUCK_NOW = ramp(0.38, 14);
  const BROKEN_NOW = ramp(0.66, 14);
  const CARD_NOW = window_(0.44, 0.8);
</script>

<Scene id="ux" label="ux" height={340}>
  <div class="canvas" style="--track: {TRACK_W}px; --stuck: {STUCK_NOW}; --broken: {BROKEN_NOW}; --card: {CARD_NOW}; --stop: {STUCK_SHARE}">
    <p class="legend">see where users get stuck, and where the app breaks.</p>

    <div class="frame">
      <div class="track">
        <svg class="lines" viewBox="0 0 {TRACK_W} 560" width={TRACK_W} height="560" aria-hidden="true">
          <path d={PATH} fill="none" stroke="#2f6bff" stroke-width="2" stroke-dasharray="6 8" />
        </svg>

        {#each SCREENS as screen, i (screen.name)}
          <figure
            class="screen"
            class:stuck={i === STUCK_INDEX}
            class:broken={i === BROKEN_INDEX}
            style="left: {FIRST_X + i * STEP_X}px; top: {centre(i).y - CARD_H / 2}px; background-image: url({FLOW_MAP}); background-size: {screen.size}%; background-position: {screen.x}% {screen.y}%"
            role="img"
            aria-label="the {screen.name} screen"
          >
            <figcaption>{screen.name}</figcaption>
            {#if i === STUCK_INDEX}
              <span class="note">stuck. can't find the download button.</span>
            {/if}
            {#if i === BROKEN_INDEX}
              <span class="note broken-note">broken. the page throws an error.</span>
            {/if}
          </figure>
        {/each}

        <span class="walker lost" style="--path: path('{PATH}')"><Cursor name="codex" color="#ff4000" /></span>
        <span class="walker found" style="--path: path('{PATH}')"><Cursor name="claude" color="#2f6bff" /></span>
      </div>
    </div>

    <div class="swipe">
      <ClicksCard />
    </div>
  </div>
</Scene>

<style>
  .canvas {
    --s: 0.55;
    --swipe-s: 0.7;
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background-color: var(--site-raised, #3d3d3d);
    background-image: radial-gradient(rgba(255, 255, 255, 0.16) 1.5px, transparent 1.5px);
    background-size: 28px 28px;
  }

  .legend {
    position: absolute;
    top: 84px;
    left: var(--gutter);
    margin: 0;
    font-family: var(--sx-font);
    font-weight: 600;
    letter-spacing: -0.04em;
    font-size: 19px;
    color: #fff;
  }

  .frame {
    width: 100%;
    height: calc(560px * var(--s));
    overflow: visible;
  }

  .track {
    position: relative;
    width: var(--track);
    height: 560px;
    transform-origin: 0 0;
    transform: translateX(calc(var(--p) * (100vw - var(--track) * var(--s)))) scale(var(--s));
  }

  .lines {
    position: absolute;
    inset: 0;
  }

  .screen {
    position: absolute;
    width: 320px;
    height: 200px;
    margin: 0;
    border-radius: 10px;
    border: 2px solid rgba(255, 255, 255, 0.14);
    background-repeat: no-repeat;
    background-color: #1a1a1a;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  }

  figcaption {
    position: absolute;
    left: 0;
    top: -30px;
    font-family: 'Fragment Mono', monospace;
    font-size: 15px;
    color: rgba(255, 255, 255, 0.7);
  }

  .broken {
    border-color: color-mix(in srgb, #ff4000 calc(var(--broken) * 100%), rgba(255, 255, 255, 0.14));
  }

  .broken figcaption {
    color: color-mix(in srgb, #ff4000 calc(var(--broken) * 100%), rgba(255, 255, 255, 0.7));
  }

  .stuck {
    border-color: color-mix(in srgb, #ff4000 calc(var(--stuck) * 100%), rgba(255, 255, 255, 0.14));
  }

  .stuck figcaption {
    color: color-mix(in srgb, #ff4000 calc(var(--stuck) * 100%), rgba(255, 255, 255, 0.7));
  }

  .note {
    position: absolute;
    left: 0;
    top: calc(100% + 16px);
    padding: 8px 14px;
    border-radius: 999px;
    background: #ff4000;
    color: #fff;
    font-family: var(--sx-font);
    font-size: 16px;
    white-space: nowrap;
    opacity: var(--stuck);
    transform: translateY(calc((1 - var(--stuck)) * 10px));
  }

  .broken-note {
    opacity: var(--broken);
    transform: translateY(calc((1 - var(--broken)) * 10px));
  }

  .swipe {
    position: absolute;
    right: 32px;
    bottom: 32px;
    width: 300px;
    opacity: var(--card);
    transform-origin: 100% 100%;
    transform: scale(calc(var(--swipe-s) - 0.1 + var(--card) * 0.1));
    pointer-events: none;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    border-radius: 10px;
  }

  .swipe :global(.rui) {
    background: #161616;
  }

  .walker {
    position: absolute;
    left: 0;
    top: 0;
    width: 22px;
    height: 26px;
    offset-path: var(--path);
    offset-rotate: 0deg;
    offset-anchor: 0 0;
  }

  .found {
    offset-distance: clamp(0%, calc(var(--p) * 125% - 5%), 100%);
  }

  .lost {
    offset-distance: clamp(0%, calc(var(--p) * 125% - 9%), var(--stop));
  }

  @media (min-width: 900px) {
    .canvas {
      --s: 0.85;
      --swipe-s: 0.84;
    }

    .legend {
      font-size: 26px;
    }
  }
</style>
