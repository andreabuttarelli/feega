<script lang="ts">
  import { PLANS_PATH } from '$lib/billing-path';
  import { cloudFrom } from '$lib/cloud-from';
  import type { Currency } from '../../../packages/pricing/src/currency';

  let { editors, currency }: { editors: number; currency: Currency } = $props();
</script>

<aside class="banner" data-testid="cloud-team-banner">
  <p>Your team has {editors} editors and no plan. Editors other than you can't edit until you choose a Feega Cloud plan, from {cloudFrom(currency)} a month for the whole team.</p>
  <a class="fd-pill compact primary" href={PLANS_PATH} data-testid="cloud-team-banner-start">Choose a plan</a>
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
</style>
