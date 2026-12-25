<script lang="ts">
  import Scaled from './hero/Scaled.svelte';
  import { Fit } from './hero/fit';
  import Deferred from './real/Deferred.svelte';

  const APP = { width: 640, height: 420 };
</script>

<div class="bleed">
  <Scaled width={APP.width} height={APP.height} fit={Fit.Width}><Deferred load={() => import('./real/ConnectorsApp.svelte')} /></Scaled>
</div>

<style>
  .bleed {
    position: relative;
    margin: 4px 0 0 22px;
    overflow: hidden;
  }

  @media (min-width: 900px) {
    .bleed {
      margin: 4px 0 0 26px;
    }
  }
</style>
