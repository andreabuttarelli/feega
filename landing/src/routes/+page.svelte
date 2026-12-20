<script lang="ts">
  import Hero from '$lib/site/home/Hero.svelte';
  import HeroTitle from '$lib/site/home/HeroTitle.svelte';
  import Compare from '$lib/site/home/Compare.svelte';
  import Codebase from '$lib/site/home/Codebase.svelte';
  import EditorGuide from '$lib/site/home/EditorGuide.svelte';
  import Pricing from '$lib/site/pricing/Pricing.svelte';
  import { PLAN } from '$lib/site/pricing/plan';
  import CompareGrid from '$lib/site/home/CompareGrid.svelte';
  import DownloadGrid from '$lib/site/home/DownloadGrid.svelte';
  import FreeSection from '$lib/site/home/FreeSection.svelte';
  import Closing from '$lib/site/home/Closing.svelte';
  import { homeJsonLd } from '$lib/site/structured-data';

  import { HOME_META } from '$lib/site/seo';
  import type { Currency } from '../../../packages/pricing/src/currency';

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
  {@html homeJsonLd(currency)}
</svelte:head>

<div class="site-home">
<Hero>
  {#snippet title()}<HeroTitle />{/snippet}
</Hero>
<Compare />
<div class="chapters">
  <Codebase />
</div>

<EditorGuide />


<div class="cool">
  <FreeSection {currency} />
  <Pricing plan={PLAN} {currency} onchoose={(next) => (chosen = next)} />
  <CompareGrid />
  <DownloadGrid />
</div>



<Closing />
</div>


<style>
  .site-home {
    background: linear-gradient(#161616 0%, #000 5.37446%);
    overflow-x: clip;
  }

  .cool {
    background: var(--site-raised);
  }
</style>
