<script lang="ts">
  import Deferred from './real/Deferred.svelte';
</script>

<article class="review-box">
  <header class="head">
    <h3>every request in one inbox</h3>
    <p>read it, approve it or reply. your answer goes back to the agent.</p>
  </header>

  <div class="stage">
    <Deferred load={() => import('./real/ReviewApp.svelte')} />
  </div>
</article>

<style>
  .review-box {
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
    display: grid;
    place-items: center;
    padding: 36px 20px 48px;
    overflow: hidden;
    border-radius: 16px;
    background-color: var(--ux-stage-color);
    background-image: var(--ux-stage-dots);
    background-size: var(--ux-stage-dot-size) var(--ux-stage-dot-size);
  }

  @media (max-width: 719px) {
    .stage {
      padding: 28px 8px 32px;
    }
  }

  @media (min-width: 1100px) {
    .review-box {
      grid-row: span 2;
      grid-template-rows: subgrid;
    }

    .stage {
      padding: 44px 24px 56px;
    }
  }

  .stage :global(.slot) {
    display: grid;
    justify-items: center;
    height: 380px;
  }
</style>
