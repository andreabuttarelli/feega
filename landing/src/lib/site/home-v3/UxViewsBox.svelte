<script lang="ts">
  import Deferred from './real/Deferred.svelte';

  const WINDOW_WIDTH = 1100;
  const WINDOW_HEIGHT = 660;
  const STAGE_INSET = 28;
  const CROP_OVERSHOOT = 1;

  let stageWidth = $state(WINDOW_WIDTH);
  let stageHeight = $state(WINDOW_HEIGHT);

  const fitScale = $derived(Math.max(((stageWidth - STAGE_INSET) / WINDOW_WIDTH) * CROP_OVERSHOOT, ((stageHeight - STAGE_INSET) / WINDOW_HEIGHT) * CROP_OVERSHOOT));
</script>

<article class="views-box">
  <header class="head">
    <h3>a self-improving harness</h3>
    <p>agents build custom database views, charts, and dashboards inside your editor.</p>
  </header>

  <div class="stage" bind:clientWidth={stageWidth} bind:clientHeight={stageHeight} style:--scale={fitScale}>
    <div class="window">
      <div class="titlebar" aria-hidden="true">
        <i class="r"></i><i class="y"></i><i class="g"></i>
        <span class="win-title">feega / data views</span>
      </div>

      <div class="content">
        <Deferred load={() => import('./real/ViewsApp.svelte')} />
      </div>
    </div>
  </div>
</article>

<style>
  .views-box {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 24px;
    font-family: var(--sx-font);
  }

  .head {
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 10px;
    max-width: 38ch;
    margin-inline: auto;
    padding-inline: 16px;
    text-align: center;
  }

  .head h3 {
    margin: 0;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.06;
    font-size: clamp(24px, 2.2vw, 32px);
    color: var(--site-ink);
    text-wrap: balance;
  }

  .head p {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.48;
    letter-spacing: -0.015em;
    color: color-mix(in srgb, var(--site-ink) 64%, transparent);
    text-wrap: balance;
  }

  .stage {
    position: relative;
    aspect-ratio: 840 / 500;
    overflow: hidden;
    border-radius: 16px;
    background-color: var(--ux-stage-color);
    background-image: var(--ux-stage-dots);
    background-size: var(--ux-stage-dot-size) var(--ux-stage-dot-size);
  }

  .window {
    position: absolute;
    inset: 28px auto auto 28px;
    display: grid;
    grid-template-rows: 26px minmax(0, 1fr);
    width: 1100px;
    height: 660px;
    overflow: hidden;
    transform: scale(var(--scale));
    transform-origin: top left;
    border-radius: 10px 0 0 0;
    background: var(--ui-panel);
  }

  .titlebar {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 11px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    background: var(--ui-menu);
  }

  .titlebar i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .r { background: #ff5f57; }

  .y { background: #febc2e; }

  .g { background: #28c840; }

  .win-title {
    margin-left: 8px;
    font-size: 9.5px;
    color: rgba(255, 255, 255, 0.42);
  }

  @media (max-width: 719px) {
    .stage {
      aspect-ratio: 370 / 270;
    }

    .window {
      inset: 44px auto auto 36px;
      transform: scale(0.36);
      box-shadow: none;
    }
  }

  @media (min-width: 1100px) {
    .stage {
      aspect-ratio: auto;
    }

    .views-box {
      grid-row: span 2;
      grid-template-rows: subgrid;
    }
  }

  .content {
    min-height: 0;
  }
</style>
