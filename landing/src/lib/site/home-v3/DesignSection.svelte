<script lang="ts">
  import Head from './Head.svelte';
  import Deferred from './real/Deferred.svelte';
  import FixedFit from './FixedFit.svelte';

  const BOX_WIDTH = 720;
  const BOX_HEIGHT = 640;
</script>

<section class="design" id="design" data-hides-ask-ai aria-labelledby="design-title">
  <div class="inner">
    <Head id="design" align="center" title="an IDE focused on what matters: your product" lead="design by hand, or with your agents. direct visual control for precision, proactive agents for speed." />

    <div class="grid">
      <FixedFit width={BOX_WIDTH} height={BOX_HEIGHT}><Deferred load={() => import('./ManualEditBox.svelte')} /></FixedFit>
      <FixedFit width={BOX_WIDTH} height={BOX_HEIGHT}><Deferred load={() => import('./AgentEditBox.svelte')} /></FixedFit>
    </div>
  </div>
</section>

<style>
  .design {
    box-sizing: border-box;
    width: 100%;
    padding: 112px 10px 96px;
    background: #000;
  }

  .inner {
    width: 100%;
  }

  .inner :global(.head) {
    padding-inline: 12px;
    margin-bottom: 40px;
  }

  .grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
  }

  @media (min-width: 1100px) {
    .design {
      padding: 152px 12px 136px;
    }

    .inner :global(.head) {
      padding-inline: 24px;
      margin-bottom: 52px;
    }

    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: minmax(0, 1fr);
      height: clamp(560px, 72svh, 680px);
      gap: 12px;
    }
  }
</style>
