<script lang="ts">
  import PriceGrid from '$lib/site/pricing/PriceGrid.svelte';
  import PricingFaq from '$lib/site/pricing/PricingFaq.svelte';
  import CurrencySwitch from '$lib/site/pricing/CurrencySwitch.svelte';
  import { pricingMeta } from '$lib/site/seo';
  import { faqFor } from '$lib/site/home';
  import { faqJsonLd } from '$lib/site/structured-data';
  import type { Currency } from '../../../../packages/pricing/src/currency';
  import { cloudFrom } from '$lib/site/pricing/plan';

  let { data } = $props();

  let chosen = $state<Currency | null>(null);

  const currency = $derived(chosen ?? data.currency);

  const from = $derived(cloudFrom(currency));
  const meta = $derived(pricingMeta(from));
  const faq = $derived(faqFor(from));
</script>

<svelte:head>
  <title>{meta.title}</title>
  <meta name="description" content={meta.description} />
  <meta property="og:title" content={meta.title} />
  <meta property="og:description" content={meta.description} />
  <meta name="twitter:title" content={meta.title} />
  <meta name="twitter:description" content={meta.description} />
  {@html faqJsonLd(faq)}
</svelte:head>

<div class="raised">
<main class="page site-wide">
  <h1>pricing</h1>
  <p class="lead">Feega is free on your computer. Feega Cloud adds AI credits, projects that run in the cloud and sharing with your whole team. One price, unlimited seats.</p>

  <div class="currency"><CurrencySwitch {currency} onchoose={(next) => (chosen = next)} /></div>

  <PriceGrid {currency} />

  <PricingFaq items={faq} />
</main>
</div>

<style>
  .raised {
    background: var(--site-raised);
  }

  .page {
    padding: 140px 12px var(--site-section);
    color: var(--site-ink);
    font-size: 16px;
    line-height: 1.45;
  }

  h1 {
    margin: 0;
    font-size: 72px;
    line-height: 0.95;
    letter-spacing: -0.05em;
  }

  .currency {
    display: flex;
    margin: 0 0 16px;
  }

  .lead {
    max-width: 760px;
    margin: 20px 0 24px;
    font-size: 20px;
    line-height: 1.35;
    opacity: 0.7;
  }

  @media (min-width: 810px) {
    .page {
      padding: 160px 0 var(--site-section);
      font-size: 18px;
    }

    h1 {
      font-size: 120px;
    }

    .lead {
      font-size: 26px;
    }
  }
</style>
