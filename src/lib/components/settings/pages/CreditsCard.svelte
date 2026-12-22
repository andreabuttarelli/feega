<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { Currency } from '../../../../../packages/pricing/src/currency';
  import { formatMoney } from '../../../../../packages/pricing/src/prices';
  import { formatCredits } from '$lib/components/credit-amount-format';
  import { BillingLinkError, creditsLink } from '$lib/settings/billing-links';
  import type { TopUp } from '$lib/credit-ladder';

  let { balance, packs, canManage }: { balance: number; packs: readonly TopUp[]; canManage: boolean } = $props();

  let buying = $state<number | null>(null);
  let failed = $state(false);

  async function buy(credits: number) {
    buying = credits;
    failed = false;
    const link = await creditsLink(credits);
    if (link.url) {
      window.location.assign(link.url);
      return;
    }
    failed = link.error !== undefined;
    buying = null;
  }
</script>

<section class="credits" data-testid="billing-credits">
  <div class="head">
    <h3>{$_('app.settings.billing.creditsTitle')}</h3>
    <p class="balance" data-testid="credits-balance">{$_('app.settings.billing.creditsBalance', { values: { count: formatCredits(balance) } })}</p>
  </div>
  <p class="note">{$_('app.settings.billing.creditsNote')}</p>
  {#if canManage}
    <div class="packs">
      {#each packs as pack (pack.credits)}
        <button type="button" class="pack" disabled={buying !== null} onclick={() => buy(pack.credits)} data-testid="credits-buy" data-credits={pack.credits}>
          <span class="amount">{formatCredits(pack.credits)}</span>
          <span class="price">{buying === pack.credits ? $_('app.settings.billing.creditsOpening') : formatMoney(pack.price, Currency.Eur)} <small class="vat">{$_('app.settings.billing.creditsVat')}</small></span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="note">{$_('app.settings.billing.ownerOnly')}</p>
  {/if}
  {#if failed}
    <p class="failed" role="alert">{$_(`app.settings.billing.error.${BillingLinkError.Unavailable}`)}</p>
  {/if}
</section>

<style>
  .credits {
    display: grid;
    gap: 16px;
    padding: 24px;
    border-radius: 24px;
    background: var(--sx-pill);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  h3,
  p {
    margin: 0;
  }

  .balance {
    font-weight: 500;
  }

  .note {
    opacity: 0.7;
  }

  .packs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 12px;
  }

  .pack {
    display: grid;
    gap: 4px;
    padding: 16px;
    border: 0;
    border-radius: 16px;
    background: var(--sx-accent);
    color: #fff;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .pack:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .amount {
    font-size: 20px;
    font-weight: 500;
  }

  .failed {
    color: var(--sx-accent);
  }
</style>
