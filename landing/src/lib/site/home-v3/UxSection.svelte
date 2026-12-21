<script lang="ts">
  import UxFlowsBox from './UxFlowsBox.svelte';
  import UxReviewBox from './UxReviewBox.svelte';
  import UxViewsBox from './UxViewsBox.svelte';

  const HIGHLIGHTS: readonly string[] = [
    'desktop and phone replay on every route',
    'user journeys alongside headless MCP and API steps',
    'live agent findings with one-click fixes in code'
  ];
</script>

<section class="ux" id="ux" data-hides-ask-ai aria-labelledby="ux-title">
  <div class="row top">
    <div class="intro">
      <h2 id="ux-title">map every user and agent flow</h2>
      <p class="lead">see every path through your app, watch where users get stuck, and catch broken flows automatically.</p>

      <ul class="points">
        {#each HIGHLIGHTS as item (item)}
          <li>
            <span class="sq" aria-hidden="true"></span>
            <span>{item}</span>
          </li>
        {/each}
      </ul>
    </div>

    <div class="mockup">
      <UxFlowsBox />
    </div>
  </div>

  <div class="row bottom">
    <UxReviewBox />
    <UxViewsBox />
  </div>
</section>

<style>
  .ux {
    box-sizing: border-box;
    display: grid;
    gap: 10px;
    width: 100%;
    padding: 88px 10px 96px;
    background: #000;
    font-family: var(--sx-font);
  }

  .row {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
  }

  .row.bottom {
    --ux-stage-color: #111;
    --ux-stage-dots: radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px);
    --ux-stage-dot-size: 18px;
    margin-top: 52px;
    row-gap: 52px;
  }

  @media (max-width: 719px) {
    .row.bottom {
      --ux-stage-color: #1a1a1a;
    }
  }

  .mockup {
    display: grid;
    min-width: 0;
    min-height: 0;
  }

  .intro {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 20px;
    padding: 28px 18px 32px;
    background: transparent;
    color: var(--site-ink);
    text-align: left;
  }

  h2 {
    margin: 0;
    max-width: 16ch;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.04;
    font-size: clamp(32px, 8.5vw, 48px);
    color: var(--site-ink);
    text-wrap: balance;
  }

  .lead {
    margin: 0;
    max-width: 38ch;
    font-size: 16px;
    line-height: 1.5;
    letter-spacing: -0.015em;
    color: color-mix(in srgb, var(--site-ink) 66%, transparent);
  }

  .points {
    display: grid;
    gap: 10px;
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }

  .points li {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
    line-height: 1.4;
    letter-spacing: -0.01em;
    color: color-mix(in srgb, var(--site-ink) 80%, transparent);
  }

  .sq {
    width: 7px;
    height: 7px;
    flex: none;
    border-radius: 2px;
    background: #ff5100;
  }

  @media (min-width: 1100px) {
    .ux {
      gap: 12px;
      padding: 96px 12px 104px;
    }

    .row {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .row.top {
      grid-template-rows: minmax(0, 1fr);
      height: clamp(480px, 58svh, 570px);
    }

    .row.bottom {
      grid-template-rows: auto minmax(0, 1fr);
      margin-top: 72px;
      row-gap: 28px;
      column-gap: 12px;
    }

    .mockup {
      order: 1;
      height: 100%;
    }

    .intro {
      order: 2;
      padding: 36px 56px;
      gap: 20px;
    }

    h2 {
      font-size: clamp(36px, 3.2vw, 50px);
    }

    .lead {
      font-size: 17px;
    }
  }
</style>
