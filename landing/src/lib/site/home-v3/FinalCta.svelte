<script lang="ts">
  import InstallCta from '../InstallCta.svelte';
  import CityBackdrop from './CityBackdrop.svelte';
</script>

<section class="closing" aria-labelledby="closing-title">
  <div class="bg" aria-hidden="true"><CityBackdrop /></div>
  <div class="inner">
    <h2 id="closing-title">your app, getting better every day</h2>
    <InstallCta id="closing-install" place="closing" />
  </div>
</section>

<style>
  .closing {
    position: relative;
    z-index: 2;
    height: 440px;
    background: #000;
  }

  .bg {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }

  .closing::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    background:
      linear-gradient(to bottom, #000 0%, rgba(0, 0, 0, 0.36) 8%, transparent 24%),
      radial-gradient(ellipse 68% 54% at 50% 46%, rgba(0, 0, 0, 0.3), transparent 78%);
    pointer-events: none;
  }

  .inner {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 26px;
    padding: 0 20px 64px;
    text-align: center;
  }

  h2 {
    margin: 0;
    max-width: 14ch;
    font-family: 'Instrument Serif', serif;
    font-variation-settings: normal;
    font-weight: 400;
    letter-spacing: -0.04em;
    line-height: 0.95;
    color: var(--site-ink);
    font-size: 48px;
    text-shadow: 0 8px 32px rgba(0, 0, 0, 0.6);
    text-wrap: balance;
  }

  .closing :global(.star) {
    background: rgba(0, 0, 0, 0.56);
    border-color: rgba(255, 255, 255, 0.28);
    backdrop-filter: blur(8px);
  }

  .closing :global(.star:hover) {
    background: rgba(0, 0, 0, 0.72);
    border-color: #fff;
  }

  @media (min-width: 900px) {
    .closing {
      height: 560px;
    }

    .inner {
      padding-bottom: 88px;
    }

    h2 {
      font-size: 76px;
    }
  }
</style>
