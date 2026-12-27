<script lang="ts">
  import Scaled from './hero/Scaled.svelte';
  import WindowLights from './real/WindowLights.svelte';
  import { Fit } from './hero/fit';
  import Deferred from './real/Deferred.svelte';

  const APP = { width: 1100, height: 560 };
</script>

<div class="bleed">
  <div class="window">
    <WindowLights />

    <div class="content">
      <Scaled width={APP.width} height={APP.height} fit={Fit.Width}><Deferred load={() => import('./real/TeamApp.svelte')} /></Scaled>
    </div>
  </div>
</div>

<style>
  .bleed {
    display: grid;
    padding: 4px 0 0 22px;
    overflow: hidden;
  }

  .window {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    width: 100%;
    margin-bottom: -22px;
    overflow: hidden;
    border-radius: 12px 0 0 0;
    background: var(--sh-bg, #080808);
    box-shadow: 0 22px 56px rgba(0, 0, 0, 0.58);
  }

  @media (min-width: 900px) {
  .bleed {
      padding: 4px 0 0 26px;
    }
  }

  .content {
    position: relative;
    min-height: 0;
    overflow: hidden;
  }
</style>
