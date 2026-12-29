<script lang="ts">
  import { CloudInterval } from '$lib/cloud-pricing';
  import type { Currency } from '../../../packages/pricing/src/currency';
  import { formatMoney, priceOf } from '../../../packages/pricing/src/prices';
  import { checkoutLink } from '$lib/settings/billing-links';

  let { editors, currency }: { editors: number; currency: Currency } = $props();

  const PRICE = $derived(formatMoney(priceOf(currency, CloudInterval.Monthly).perMonth, currency));

  let opening = $state(false);
  let failed = $state(false);

  async function start() {
    opening = true;
    failed = false;
    const link = await checkoutLink(CloudInterval.Monthly, currency);
    if (link.url) {
      window.location.assign(link.url);
      return;
    }
    failed = true;
    opening = false;
  }
</script>

<aside class="banner" data-testid="cloud-team-banner">
  <p>
    Your team has {editors} editors and no Feega Teams plan. Editors other than you can't edit until it starts.
    {#if failed}<span role="alert">Checkout did not open. Try again.</span>{/if}
  </p>
  <button type="button" class="fd-pill compact primary" onclick={start} disabled={opening} data-testid="cloud-team-banner-start">
    Start Feega Teams ({editors} × {PRICE})
  </button>
</aside>

<style>
  .banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sx-s2) var(--sx-s4);
    margin-bottom: 14px;
    padding: var(--sx-s3) var(--sx-s5);
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    font-size: 14px;
    line-height: 1.4;
    color: var(--sx-ink-2);
  }

  p {
    margin: 0;
  }

  button:disabled {
    opacity: 0.6;
    cursor: default;
  }
</style>
