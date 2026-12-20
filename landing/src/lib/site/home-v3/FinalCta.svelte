<script lang="ts">
  import InstallCta from '../InstallCta.svelte';
  import CityBackdrop from './CityBackdrop.svelte';
</script>

<section class="closing" aria-labelledby="closing-title">
  <CityBackdrop />
  <div class="inner">
    <h2 id="closing-title">your app, getting better every day.</h2>
    <InstallCta id="closing-install" place="closing" />
  </div>
</section>

<style>
  .closing {
    position: relative;
    height: 420px;
    overflow: hidden;
    background: #000;
  }

  .inner {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 24px;
    padding: 0 20px;
    text-align: center;
  }

  h2 {
    margin: 0;
    max-width: 16ch;
    font-family: var(--sx-font);
    font-weight: 600;
    letter-spacing: -0.05em;
    line-height: 1;
    color: #fff;
    font-size: 34px;
    text-wrap: balance;
  }

  @media (min-width: 900px) {
    .closing {
      height: 540px;
    }

    h2 {
      font-size: 56px;
    }
  }
</style>
