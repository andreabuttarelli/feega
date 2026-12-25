<script lang="ts">
  import Scaled from './hero/Scaled.svelte';
  import { Fit } from './hero/fit';
  import Deferred from './real/Deferred.svelte';

  const APP = { width: 1100, height: 560 };
</script>

<div class="bleed">
  <div class="window">
    <div class="titlebar" aria-hidden="true">
      <i class="r"></i><i class="y"></i><i class="g"></i>
      <span class="win-title">feega / studio-mac</span>
    </div>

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
    grid-template-rows: 24px minmax(0, 1fr);
    width: 100%;
    margin-bottom: -22px;
    overflow: hidden;
    border-radius: 12px 0 0 0;
    background: var(--ui-panel);
    box-shadow: 0 22px 56px rgba(0, 0, 0, 0.58);
  }

  .titlebar {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px;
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
    color: rgba(255, 255, 255, 0.44);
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
