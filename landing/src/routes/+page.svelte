<script lang="ts">
  import HeroBand from '$lib/site/home-v3/hero/HeroBand.svelte';
  import DesignSection from '$lib/site/home-v3/DesignSection.svelte';
  import UxSection from '$lib/site/home-v3/UxSection.svelte';
  import LoopSection from '$lib/site/home-v3/LoopSection.svelte';
  import BentoSection from '$lib/site/home-v3/BentoSection.svelte';
  import Pricing from '$lib/site/pricing/Pricing.svelte';
  import { PLAN } from '$lib/site/pricing/plan';
  import type { Currency } from '../../../packages/pricing/src/currency';
  import FreeSection from '$lib/site/home/FreeSection.svelte';
  import CompareGrid from '$lib/site/home/CompareGrid.svelte';
  import DownloadGrid from '$lib/site/home/DownloadGrid.svelte';
  import FinalCta from '$lib/site/home-v3/FinalCta.svelte';
  import { homeJsonLd } from '$lib/site/structured-data';

  import { HOME_META } from '$lib/site/seo';

  let { data } = $props();

  let chosen = $state<Currency | null>(null);

  const currency = $derived(chosen ?? data.currency);
</script>

<svelte:head>
  <title>{HOME_META.title}</title>
  <meta name="description" content={HOME_META.description} />
  <meta property="og:title" content={HOME_META.title} />
  <meta property="og:description" content={HOME_META.description} />
  <meta name="twitter:title" content={HOME_META.title} />
  <meta name="twitter:description" content={HOME_META.description} />
  {@html homeJsonLd(data.currency)}
</svelte:head>

<div class="site-home v3">
  <HeroBand />
  <DesignSection />
  <UxSection />
  <LoopSection />
  <div class="band black" data-hides-ask-ai>
    <div class="wrap roomy"><BentoSection /></div>
  </div>
  <div class="band grey" data-hides-ask-ai>
    <div class="wrap stacked">
      <FreeSection {currency} />
      <Pricing plan={PLAN} {currency} onchoose={(next) => (chosen = next)} />
      <CompareGrid />
      <DownloadGrid />
    </div>
  </div>
  <div data-hides-ask-ai><FinalCta /></div>
</div>

<style>
  .site-home {
    --rhythm: 80px;
    padding-bottom: 60px;
    background: #000;
    overflow-x: clip;
  }

  .balanced {
    display: block;
    max-width: 60ch;
    margin: 0 auto;
    text-wrap: balance;
  }

  .v3 :global(.install) {
    zoom: 0.85;
  }

  .v3 :global(.hero) {
    padding-bottom: var(--rhythm);
  }

  .v3 :global(:is(.free, .pricing, .compare-grid, .downloads).site-wide) {
    width: auto;
    max-width: none;
    margin: 0;
    padding: 0;
  }

  .site-home.v3 :global(section:is(.compare-grid, .downloads) h2) {
    margin: 0 0 32px;
    font-family: var(--sx-font);
    font-weight: 600;
    letter-spacing: -0.05em;
    line-height: 1;
    font-size: 34px;
    color: #fff;
  }

  .black {
    --surface: #121212;
    background: #000;
  }

  .grey {
    --surface: #0d0d0d;
    background: var(--site-raised, #3d3d3d);
  }

  .wrap {
    display: grid;
    gap: 12px;
    width: min(100% - 40px, var(--site-max));
    margin: 0 auto;
    padding: var(--rhythm) 0;
  }

  .stacked {
    gap: var(--rhythm);
  }

  .roomy {
    padding-block: calc(var(--rhythm) * 1.5);
  }

  @media (min-width: 810px) {
    .site-home {
      --rhythm: 120px;
      padding-bottom: 80px;
    }

    .wrap {
      width: min(100% - 48px, var(--site-max));
    }

    .site-home.v3 :global(section:is(.compare-grid, .downloads) h2) {
      font-size: 46px;
    }
  }

  @media (min-width: 1200px) {
    .wrap {
      width: min(100% - 64px, var(--site-max));
    }

    .v3 :global(.hero) {
      padding-inline: 0;
    }
  }
</style>
