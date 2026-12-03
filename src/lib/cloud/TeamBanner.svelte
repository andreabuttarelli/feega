<script lang="ts">
  import { CLOUD_CURRENCY_SYMBOL, CLOUD_PRICES, CloudInterval } from '$lib/cloud-pricing';
  import { checkoutLink } from '$lib/settings/billing-links';

  let { editors }: { editors: number } = $props();

  const PRICE = CLOUD_PRICES[CloudInterval.Monthly].perMonth;

  let opening = $state(false);
  let failed = $state(false);

  async function start() {
    opening = true;
    failed = false;
    const link = await checkoutLink(CloudInterval.Monthly);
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
    Your team has {editors} editors and no Team plan. Editors other than you can't use Feega Cloud.
    {#if failed}<span role="alert">Checkout did not open. Try again.</span>{/if}
  </p>
  <button type="button" onclick={start} disabled={opening} data-testid="cloud-team-banner-start">
    Start Team plan ({editors} × {CLOUD_CURRENCY_SYMBOL}{PRICE})
  </button>
</aside>

<style>
  .banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 8px 16px;
    background: #1f1a12;
    color: #f5e6c8;
    font: 13px/1.4 system-ui, sans-serif;
  }

  p {
    margin: 0;
  }

  button {
    padding: 6px 12px;
    border: 0;
    border-radius: 6px;
    background: #ff5a00;
    color: #fff;
    font: inherit;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.6;
    cursor: default;
  }
</style>
