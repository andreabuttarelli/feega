<script lang="ts">
  import { lower } from '../lower';
  import { CLOUD_BILLING_URL, DOCS_URL, TEAM_URL } from '../links';
  import { primaryCta } from '../install';
  import { eventAttrs } from '../analytics/attrs';
  import PriceTag from './PriceTag.svelte';
  import { FREE_ROW, TEAMS_NAME, TEAMS_ROW, TRIAL_CTA, cloudCards, priceLabel } from './plan';
  import type { Currency } from '../../../../../packages/pricing/src/currency';

  let { currency }: { currency: Currency } = $props();

  const install = primaryCta();
  const cards = $derived(cloudCards(currency));
</script>

<div class="row">
  <p><strong>Free</strong> <span>{lower(FREE_ROW)}</span></p>
  <a href={install.href} {...eventAttrs('pricing_cta', { plan: 'extension' })}>get started</a>
</div>

<div class="plans" data-hides-ask-ai>
  {#each cards as card (card.name)}
    <article class="plan">
      <h3>{card.name}</h3>
      <PriceTag amount={card.price} unit="/mo" cta="get {card.name}" href={CLOUD_BILLING_URL} plan={`cloud_${card.name.toLowerCase()}`} />
      <ul>
        {#each card.lines as line (line)}<li>{lower(line)}</li>{/each}
      </ul>
    </article>
  {/each}
</div>

<div class="row">
  <p><strong>{TEAMS_NAME}, from {priceLabel(currency)}/mo per editor</strong> <span>{lower(TEAMS_ROW)}</span></p>
  <a href={TEAM_URL} {...eventAttrs('pricing_cta', { plan: 'cloud' })}>{TRIAL_CTA}</a>
</div>

<a class="billing" href={`${DOCS_URL}/more/plans-and-pricing/`}>how billing works →</a>

<style>
  p {
    margin: 0;
  }

  .plans {
    display: grid;
    gap: 16px;
    margin-top: 16px;
  }

  .plan {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 28px 24px;
    border-radius: 10px;
    background: #000;
  }

  h3 {
    margin: 0;
    font-size: 20px;
    font-weight: 400;
    letter-spacing: -0.03em;
    opacity: 0.7;
  }

  ul {
    display: grid;
    align-content: start;
    gap: 12px;
    margin: 8px 0 0;
    padding: 16px 0 0;
    border-top: 1px solid rgba(240, 238, 233, 0.15);
    list-style: none;
  }

  li {
    position: relative;
    padding-left: 24px;
  }

  li::before {
    content: '';
    position: absolute;
    top: 0.5em;
    left: 2px;
    width: 9px;
    height: 5px;
    border-bottom: 1.5px solid #ff5100;
    border-left: 1.5px solid #ff5100;
    transform: rotate(-45deg);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px 24px;
    margin-top: 16px;
    padding: 20px 24px;
    border-radius: 10px;
    background: #000;
  }

  .row strong {
    display: block;
    font-size: 20px;
    font-weight: 400;
    letter-spacing: -0.03em;
  }

  .row span {
    opacity: 0.7;
  }

  .row a {
    padding: 10px 20px;
    border-radius: 100px;
    box-shadow: inset 0 0 0 1px rgba(240, 238, 233, 0.4);
    text-decoration: none;
  }

  .row a:hover {
    background: rgba(240, 238, 233, 0.1);
  }

  .row a:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 3px;
  }

  .billing {
    display: inline-block;
    margin-top: 24px;
    padding: 4px 0;
    border-bottom: 1px solid currentColor;
  }

  @media (min-width: 810px) {
    .plans {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  @media (min-width: 1200px) {
    .plan {
      padding: 32px;
    }

    .row {
      padding: 20px 32px;
    }
  }
</style>
