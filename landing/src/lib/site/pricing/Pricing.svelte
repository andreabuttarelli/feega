<script lang="ts">
  import PriceGrid from './PriceGrid.svelte';
  import PricingFaq from './PricingFaq.svelte';
  import { PRICING_PATH } from '../paths';
  import { eventAttrs } from '../analytics/attrs';
  import CurrencySwitch from './CurrencySwitch.svelte';
  import { faqFor } from '../home';
  import { cloudCards, type CloudPlan } from './plan';
  import type { Currency } from '../../../../../packages/pricing/src/currency';
  import { priceCopy } from '../../../../../packages/pricing/src/prices';

  let { currency, onchoose }: { plan: CloudPlan; currency: Currency; onchoose: (currency: Currency) => void } = $props();
</script>

<section class="pricing site-wide" id="pricing" aria-labelledby="pricing-title">
  <header>
    <h2 id="pricing-title" data-agent-id="pricing-title">Free on your computer. From {cloudCards(currency)[0].price} in the cloud.</h2>
    <div class="currency"><CurrencySwitch {currency} {onchoose} /></div>
  </header>

  <PriceGrid {currency} />

  <PricingFaq items={faqFor(priceCopy(currency))} />

  <a class="full" href={PRICING_PATH} {...eventAttrs('pricing_cta', { plan: 'full_pricing' })}>see full pricing →</a>
</section>

<style>
  .pricing {
    padding: var(--site-section) 12px;
    color: var(--site-ink);
    font-size: 16px;
    line-height: 1.45;
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px 24px;
    margin: 0 0 32px;
  }

  h2 {
    margin: 0;
    max-width: 900px;
    text-wrap: balance;
    font-size: 34px;
    line-height: 36px;
    letter-spacing: -0.04em;
    font-weight: 400;
  }

  .full {
    display: inline-block;
    margin-top: 24px;
    padding: 4px 0;
    border-bottom: 1px solid currentColor;
  }

  .full:focus-visible {
    outline: 2px solid #ff5100;
    outline-offset: 3px;
  }

  @media (min-width: 810px) {
    .pricing {
      padding: var(--site-section) 0;
      font-size: 18px;
    }

    h2 {
      font-size: 40px;
      line-height: 42px;
    }
  }

  @media (min-width: 1200px) {
    h2 {
      font-size: 48px;
      line-height: 50px;
    }
  }
</style>
