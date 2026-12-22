<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { invalidateAll } from '$app/navigation';
  import { Currency } from '../../../../../packages/pricing/src/currency';
  import { formatMoney } from '../../../../../packages/pricing/src/prices';
  import { formatCredits } from '$lib/components/credit-amount-format';
  import { BillingLinkError, PlanStep, creditsLink, planStep } from '$lib/settings/billing-links';
  import { CREDITS_PLAN_ANCHOR, TOP_UP_ANCHOR } from '$lib/billing-path';
  import { AddOnState } from '$lib/credit-plans';
  import type { AddOnView } from '$lib/server/ai-credits/addon-subscription';
  import { formatDay } from './billing-format';
  import type { TopUp } from '$lib/credit-ladder';
  import type { CreditPlan } from '$lib/credit-plans';

  type CreditsView = { balance: number; monthly: number; extra: number; monthlyEndsAt: string | null; packs: readonly TopUp[]; plans: readonly CreditPlan[]; soon: readonly number[]; plansOpen: boolean; plan: AddOnView | null };

  let { credits, canManage }: { credits: CreditsView; canManage: boolean } = $props();

  let buying = $state<number | null>(null);
  let working = $state<string | null>(null);
  let failed = $state(false);

  const current = $derived(credits.plan?.plan ?? null);
  const hasPlan = $derived(credits.plan !== null);
  const planState = $derived(credits.plan?.state ?? null);
  const pendingCredits = $derived(credits.plan?.pendingPlan && 'credits' in credits.plan.pendingPlan ? formatCredits(credits.plan.pendingPlan.credits) : '');
  const day = (iso: string | null) => formatDay(iso) ?? '';

  async function buy(amount: number) {
    buying = amount;
    failed = false;
    const link = await creditsLink(amount);
    if (link.url) {
      window.location.assign(link.url);
      return;
    }
    failed = link.error !== undefined;
    buying = null;
  }

  async function run(step: PlanStep, plan?: string) {
    working = plan ?? step;
    failed = false;
    const result = await planStep(step, plan);
    if (result.url) {
      window.location.assign(result.url);
      return;
    }
    failed = result.error !== undefined;
    working = null;
    if (!failed) {
      await invalidateAll();
    }
  }
</script>

<section class="credits" data-testid="billing-credits">
  <div class="head">
    <h3>{$_('app.settings.billing.creditsTitle')}</h3>
    <p class="balance" data-testid="credits-balance">{$_('app.settings.billing.creditsBalance', { values: { count: formatCredits(credits.balance) } })}</p>
  </div>
  {#if hasPlan}
    <p class="split" data-testid="credits-split">
      {$_('app.settings.billing.creditsMonth', { values: { count: formatCredits(credits.monthly) } })} · {$_('app.settings.billing.creditsExtra', { values: { count: formatCredits(credits.extra) } })}
    </p>
    {#if credits.monthlyEndsAt}
      <p class="note">{$_('app.settings.billing.creditsMonthEnds', { values: { date: day(credits.monthlyEndsAt) } })}</p>
    {/if}
  {/if}
  <p class="note">{$_('app.settings.billing.creditsNote')}</p>
  {#if canManage}
    <h4>{$_('app.settings.billing.creditsTopUp')}</h4>
    <div id={TOP_UP_ANCHOR} class="packs">
      {#each credits.packs as pack (pack.credits)}
        <button type="button" class="pack" disabled={buying !== null} onclick={() => buy(pack.credits)} data-testid="credits-buy" data-credits={pack.credits}>
          <span class="amount">{formatCredits(pack.credits)}</span>
          <span class="price">{buying === pack.credits ? $_('app.settings.billing.creditsOpening') : formatMoney(pack.price, Currency.Eur)} <small class="vat">{$_('app.settings.billing.creditsVat')}</small></span>
        </button>
      {/each}
    </div>
    {#if credits.plansOpen}
      <div id={CREDITS_PLAN_ANCHOR} class="plans" data-testid="credits-plans">
        <h4>{$_('app.settings.billing.creditsPlansTitle')}</h4>
        {#if planState === AddOnState.PastDue}
          <p class="failed" role="alert">{$_('app.settings.billing.creditsPlanPastDue')}</p>
        {:else if planState === AddOnState.Ending}
          <p class="note">{$_('app.settings.billing.creditsPlanEnding', { values: { date: day(credits.plan?.endsAt ?? null) } })}</p>
        {:else if credits.plan?.pendingPlan}
          <p class="note">{$_('app.settings.billing.creditsPlanPending', { values: { plan: pendingCredits, date: day(credits.plan.renewsAt) } })}</p>
        {:else if credits.plan?.renewsAt}
          <p class="note">{$_('app.settings.billing.creditsPlanRenews', { values: { date: day(credits.plan.renewsAt) } })}</p>
        {/if}
        <div class="packs">
          {#each credits.plans as plan (plan.id)}
            <div class="plan" class:on={current?.id === plan.id} data-testid="credits-plan" data-plan={plan.id}>
              <span class="amount">{$_('app.settings.billing.creditsPerMonth', { values: { count: formatCredits(plan.credits) } })}</span>
              <span class="price">{$_('app.settings.billing.creditsPlanPrice', { values: { amount: formatMoney(plan.price, Currency.Eur) } })} <small class="vat">{$_('app.settings.billing.creditsVat')}</small></span>
              {#if current?.id === plan.id}
                <span class="tag">{$_('app.settings.billing.creditsPlanCurrent')}</span>
              {:else}
                <button type="button" class="choose" disabled={working !== null || planState === AddOnState.PastDue} onclick={() => run(hasPlan ? PlanStep.Change : PlanStep.Subscribe, plan.id)} data-testid="credits-plan-choose">
                  {hasPlan ? $_('app.settings.billing.creditsPlanSwitch') : $_('app.settings.billing.creditsPlanChoose')}
                </button>
              {/if}
            </div>
          {/each}
        </div>
        {#if hasPlan && planState === AddOnState.Ending}
          <button type="button" class="link" disabled={working !== null} onclick={() => run(PlanStep.Resume)} data-testid="credits-plan-resume">{$_('app.settings.billing.creditsPlanResume')}</button>
        {:else if hasPlan}
          <button type="button" class="link" disabled={working !== null} onclick={() => run(PlanStep.Cancel)} data-testid="credits-plan-cancel">{$_('app.settings.billing.creditsPlanCancel')}</button>
        {/if}
        <p class="note">{$_('app.settings.billing.creditsComputeSoon')}</p>
      </div>
    {/if}
  {:else}
    <p class="note">{$_('app.settings.billing.ownerOnly')}</p>
  {/if}
  {#if failed}
    <p class="failed" role="alert">{$_('app.settings.billing.creditsPlanFailed')}</p>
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

  .plans {
    display: grid;
    gap: 12px;
  }

  h4 {
    margin: 0;
    font-weight: 500;
  }

  .plan {
    display: grid;
    gap: 8px;
    padding: 16px;
    border-radius: 16px;
    box-shadow: inset 0 0 0 1px var(--sx-accent);
  }

  .plan.on {
    box-shadow: inset 0 0 0 2px var(--sx-accent);
  }

  .tag {
    font-weight: 500;
  }

  .choose {
    justify-self: start;
    padding: 6px 14px;
    border: 0;
    border-radius: 12px;
    background: var(--sx-accent);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }

  .choose:disabled,
  .link:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .link {
    justify-self: start;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .failed {
    color: var(--sx-accent);
  }
</style>
