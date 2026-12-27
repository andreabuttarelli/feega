<script lang="ts">
  import Backdrop from './Backdrop.svelte';
  import WindowLights from './real/WindowLights.svelte';
  import { Scene } from '../home/dither';
  import Scaled from './hero/Scaled.svelte';
  import { Fit } from './hero/fit';
  import Deferred from './real/Deferred.svelte';

  const APP = { width: 1000, height: 640 };
</script>

<div class="flows-box" aria-label="Feega Flows editor preview">
  <div class="pixel-bg" aria-hidden="true"><Backdrop scene={Scene.Windows} /></div>

  <div class="window">
    <WindowLights />

    <div class="content">
      <Scaled width={APP.width} height={APP.height} fit={Fit.Width}><Deferred load={() => import('./real/FlowsApp.svelte')} /></Scaled>
    </div>
  </div>
</div>

<style>
  .flows-box {
    position: relative;
    box-sizing: border-box;
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    height: 460px;
    min-height: 0;
    padding: 20px 0 0 20px;
    overflow: hidden;
    border-radius: 16px;
    background: #0b0b0b;
  }

  .pixel-bg {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .window {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    width: 100%;
    height: calc(100% + 32px);
    min-height: 0;
    overflow: hidden;
    border-radius: 12px 0 0 0;
    background: var(--sh-bg, #080808);
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.68);
  }

  @media (min-width: 1100px) {
    .flows-box {
      height: 100%;
      padding: 28px 0 0 28px;
    }

    .window {
      width: 100%;
      height: calc(100% + 36px);
      border-radius: 14px 0 0 0;
    }
  }

  .content {
    position: relative;
    min-height: 0;
  }
</style>
