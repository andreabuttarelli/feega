<script lang="ts">
  import Backdrop from './Backdrop.svelte';
  import { Scene } from '../home/dither';
  import Scaled from './hero/Scaled.svelte';
  import { Fit } from './hero/fit';
  import Deferred from './real/Deferred.svelte';

  const APP = { width: 1000, height: 640 };
</script>

<div class="flows-box" aria-label="Feega Flows editor preview">
  <div class="pixel-bg" aria-hidden="true"><Backdrop scene={Scene.Windows} /></div>

  <div class="window">
    <div class="titlebar" aria-hidden="true">
      <i class="r"></i><i class="y"></i><i class="g"></i>
      <span class="win-title">feega / flows</span>
    </div>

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
    grid-template-rows: 26px minmax(0, 1fr);
    width: 100%;
    height: calc(100% + 32px);
    min-height: 0;
    overflow: hidden;
    border-radius: 12px 0 0 0;
    background: var(--ui-panel);
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.68);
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
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }

  .r { background: #ff5f57; }

  .y { background: #febc2e; }

  .g { background: #28c840; }

  .win-title {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    font-size: 10px;
    color: rgba(255, 255, 255, 0.44);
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
