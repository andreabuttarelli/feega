<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { invalidateAll } from '$app/navigation';
  import { Currency } from '../../../../../packages/pricing/src/currency';
  import { formatMoney } from '../../../../../packages/pricing/src/prices';
  import { formatCredits } from '$lib/components/credit-amount-format';
  import { BillingLinkError, PlanStep, creditsLink, planStep } from '$lib/settings/billing-links';
  import { CREDITS_PLAN_ANCHOR, TOP_UP_ANCHOR } from '$lib/billing-path';
  import { AddOnState } from '$lib/credit-plans';
  import { RECOMMENDED_PLAN_PRICE, daysUntil, perThousand, smallEdits, usageOf } from '$lib/credits-view';
  import type { AddOnView } from '$lib/server/ai-credits/addon-subscription';
  import { formatAmount, formatDay } from './billing-format';
  import type { TopUp } from '$lib/credit-ladder';
  import type { CreditPlan } from '$lib/credit-plans';

  type CreditsView = { balance: number; monthly: number; extra: number; monthlyEndsAt: string | null; packs: readonly TopUp[]; plans: readonly CreditPlan[]; soon: readonly number[]; plansOpen: boolean; plan: AddOnView | null };

  let { credits, canManage }: { credits: CreditsView; canManage: boolean } = $props();

  let buying = $state<number | null>(null);
  let working = $state<string | null>(null);
  let failed = $state(false);
  let changing = $state(false);

  const current = $derived(credits.plan?.plan ?? null);
  const hasPlan = $derived(credits.plan !== null);
  const planState = $derived(credits.plan?.state ?? null);
  const ending = $derived(planState === AddOnState.Ending);
  const pastDue = $derived(planState === AddOnState.PastDue);
  const showPlans = $derived(credits.plansOpen && (!hasPlan || changing || ending));
  const usage = $derived(current ? usageOf(current.credits, credits.monthly) : null);
  const renewsIn = $derived(daysUntil(credits.plan?.renewsAt ?? null, new Date()));
  const pendingCredits = $derived(credits.plan?.pendingPlan && 'credits' in credits.plan.pendingPlan ? formatCredits(credits.plan.pendingPlan.credits) : '');
  const day = (iso: string | null) => formatDay(iso) ?? '';
  const euro = (amount: number) => formatMoney(amount, Currency.Eur);
  const rate = (amount: number) => formatAmount(Math.round(amount * 100) / 100, 'eur');
  const planRate = $derived(credits.plans[0] ? perThousand(credits.plans[0].price, credits.plans[0].credits) : 0);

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
      changing = false;
      await invalidateAll();
    }
  }
</script>

<section class="credits" data-testid="billing-credits">
  <header class="head">
    <h3>{$_('app.settings.billing.creditsTitle')}</h3>
    <p class="balance" data-testid="credits-balance">{$_('app.settings.billing.creditsBalance', { values: { count: formatCredits(credits.balance) } })}</p>
  </header>

  {#if hasPlan && usage && current}
    <div class="usage" data-testid="credits-split">
      <p class="lead">{$_('app.settings.billing.creditsMonth', { values: { count: formatCredits(credits.monthly) } })}</p>
      <div class="bar" role="img" aria-label={$_('app.settings.billing.creditsUsed', { values: { used: formatCredits(usage.used), total: formatCredits(current.credits) } })}>
        <span class="fill" style:width="{usage.usedPercent}%"></span>
      </div>
      <div class="legend">
        <span>{$_('app.settings.billing.creditsUsed', { values: { used: formatCredits(usage.used), total: formatCredits(current.credits) } })}</span>
        {#if credits.monthlyEndsAt}
          <span>{$_('app.settings.billing.creditsRenewsIn', { values: { date: day(credits.monthlyEndsAt), days: renewsIn ?? 0 } })}</span>
        {/if}
      </div>
    </div>
    <div class="row">
      <span>{$_('app.settings.billing.creditsExtra', { values: { count: formatCredits(credits.extra) } })}</span>
      <span class="muted">{$_('app.settings.billing.creditsExtraNever')}</span>
    </div>
    <hr />
    <div class="row">
      <div>
        <span class="tag">{$_('app.settings.billing.creditsPlanCurrent')}</span>
        <p class="lead">{$_('app.settings.billing.creditsPerMonth', { values: { count: formatCredits(current.credits) } })}</p>
        <p class="muted">{$_('app.settings.billing.creditsPlanPrice', { values: { amount: euro(current.price) } })} <small>{$_('app.settings.billing.creditsVat')}</small></p>
      </div>
      {#if canManage}
        <div class="actions">
          {#if credits.plansOpen && !ending && !pastDue}
            <button type="button" class="quiet" onclick={() => (changing = !changing)} aria-expanded={changing} data-testid="credits-plan-change">{$_('app.settings.billing.creditsPlanChange')}</button>
          {/if}
          {#if ending}
            <button type="button" class="quiet" disabled={working !== null} onclick={() => run(PlanStep.Resume)} data-testid="credits-plan-resume">{$_('app.settings.billing.creditsPlanResume')}</button>
          {:else}
            <button type="button" class="quiet" disabled={working !== null} onclick={() => run(PlanStep.Cancel)} data-testid="credits-plan-cancel">{$_('app.settings.billing.creditsPlanCancel')}</button>
          {/if}
        </div>
      {/if}
    </div>
    {#if pastDue}
      <p class="failed" role="alert">{$_('app.settings.billing.creditsPlanPastDue')}</p>
    {:else if ending}
      <p class="muted">{$_('app.settings.billing.creditsPlanEnding', { values: { date: day(credits.plan?.endsAt ?? null) } })}</p>
    {:else if credits.plan?.pendingPlan}
      <p class="muted">{$_('app.settings.billing.creditsPlanPending', { values: { plan: pendingCredits, date: day(credits.plan.renewsAt) } })}</p>
    {/if}
  {:else}
    <p class="muted">{$_('app.settings.billing.creditsNote')}</p>
  {/if}

  {#if canManage && showPlans}
    <div id={CREDITS_PLAN_ANCHOR} class="group" data-testid="credits-plans">
      <div class="group-head">
        <h4>{$_('app.settings.billing.creditsPlansTitle')}</h4>
        <small class="vat">{$_('app.settings.billing.creditsVat')}</small>
      </div>
      <div class="cards">
        {#each credits.plans as plan (plan.id)}
          {@const here = current?.id === plan.id}
          {@const star = plan.price === RECOMMENDED_PLAN_PRICE}
          <article class="plan" class:star class:here data-testid="credits-plan" data-plan={plan.id}>
            <p class="flag">{star ? $_('app.settings.billing.creditsRecommended') : ''}</p>
            <p class="price"><span class="big">{euro(plan.price)}</span> <span class="unit">{$_('app.settings.billing.creditsPerMonthShort')}</span></p>
            <p class="amount">{$_('app.settings.billing.creditsPerMonth', { values: { count: formatCredits(plan.credits) } })}</p>
            <p class="buys">{$_('app.settings.billing.creditsBuys', { values: { count: formatCredits(smallEdits(plan.credits)) } })}</p>
            {#if here}
              <span class="tag">{$_('app.settings.billing.creditsPlanCurrent')}</span>
            {:else}
              <button type="button" class="choose" class:solid={star} disabled={working !== null || pastDue} onclick={() => run(hasPlan ? PlanStep.Change : PlanStep.Subscribe, plan.id)} data-testid="credits-plan-choose">{$_('app.settings.billing.creditsPlanChoose')}</button>
            {/if}
          </article>
        {/each}
      </div>
      <p class="muted fine">{$_('app.settings.billing.creditsBuysMethod')} {$_('app.settings.billing.creditsComputeSoon')}.</p>
    </div>
  {/if}

  {#if canManage}
    <details id={TOP_UP_ANCHOR} class="topup">
      <summary>{hasPlan ? $_('app.settings.billing.creditsMoreBefore') : $_('app.settings.billing.creditsJustTopUp')}</summary>
      <div class="packs">
        {#each credits.packs as pack (pack.credits)}
          <button type="button" class="pack" disabled={buying !== null} onclick={() => buy(pack.credits)} data-testid="credits-buy" data-credits={pack.credits}>
            <span class="pack-main">{buying === pack.credits ? $_('app.settings.billing.creditsOpening') : $_('app.settings.billing.creditsPackLabel', { values: { count: formatCredits(pack.credits), price: euro(pack.price) } })}</span>
            <span class="muted">{$_('app.settings.billing.creditsPerThousand', { values: { price: rate(perThousand(pack.price, pack.credits)) } })}</span>
          </button>
        {/each}
      </div>
      <p class="muted fine">{$_('app.settings.billing.creditsTopUpNote', { values: { plan: rate(planRate) } })} <small>{$_('app.settings.billing.creditsVat')}</small></p>
    </details>
  {:else}
    <p class="muted">{$_('app.settings.billing.ownerOnly')}</p>
  {/if}

  {#if failed}
    <p class="failed" role="alert">{$_('app.settings.billing.creditsPlanFailed')}</p>
  {/if}
</section>

<style>
  .credits {
    display: grid;
    gap: 20px;
    padding: 28px;
    border-radius: 24px;
    background: var(--sx-pill);
  }

  .head,
  .row,
  .group-head,
  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px 16px;
  }

  .group-head {
    justify-content: flex-start;
  }

  .row.end {
    justify-content: flex-start;
  }

  h3,
  h4,
  p,
  hr {
    margin: 0;
  }

  h3 {
    font-size: 20px;
    font-weight: 500;
  }

  h4 {
    font-weight: 500;
  }

  hr {
    border: 0;
    border-top: 1px solid var(--sx-line, rgb(255 255 255 / 0.14));
  }

  .balance,
  .lead {
    font-weight: 500;
  }

  .lead {
    font-size: 28px;
    letter-spacing: -0.02em;
  }

  .muted,
  .vat,
  .legend {
    opacity: 0.65;
    font-variant-numeric: tabular-nums;
  }

  .fine {
    font-size: 13px;
  }

  .bar {
    height: 6px;
    margin: 12px 0 8px;
    border-radius: 3px;
    background: var(--sx-line, rgb(255 255 255 / 0.14));
    overflow: hidden;
  }

  .fill {
    display: block;
    height: 100%;
    background: var(--sx-accent);
    border-radius: 3px;
  }

  .group {
    display: grid;
    gap: 14px;
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 12px;
  }

  .plan {
    display: grid;
    grid-template-rows: 16px auto auto 1fr auto;
    gap: 6px;
    padding: 20px;
    border-radius: 16px;
    box-shadow: inset 0 0 0 1px var(--sx-line, rgb(255 255 255 / 0.14));
  }

  .plan.star {
    box-shadow: inset 0 0 0 1px var(--sx-ink-3, currentColor);
  }

  .plan.here {
    background: rgb(255 255 255 / 0.06);
  }

  .flag {
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--sx-accent);
  }

  .big {
    font-size: 32px;
    font-weight: 500;
    letter-spacing: -0.03em;
  }

  .unit,
  .buys {
    opacity: 0.65;
  }

  .amount {
    font-weight: 500;
  }

  .buys {
    align-self: start;
    font-size: 14px;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .tag {
    display: inline-block;
    margin-bottom: 8px;
    justify-self: start;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.1);
    font-size: 13px;
    font-weight: 500;
  }

  .choose,
  .quiet,
  .pack {
    font: inherit;
    color: inherit;
    cursor: pointer;
    transition: background 120ms, box-shadow 120ms;
  }

  .choose {
    justify-self: stretch;
    padding: 10px 14px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--sx-line, rgb(255 255 255 / 0.3));
  }

  .choose.solid {
    background: var(--sx-accent);
    box-shadow: none;
    color: #fff;
  }

  .choose:hover:not(:disabled):not(.solid),
  .quiet:hover:not(:disabled) {
    background: rgb(255 255 255 / 0.08);
  }

  .quiet {
    justify-self: start;
    padding: 6px 12px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--sx-line, rgb(255 255 255 / 0.3));
  }

  .choose:focus-visible,
  .quiet:focus-visible,
  .pack:focus-visible,
  summary:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .topup {
    border-top: 1px solid var(--sx-line, rgb(255 255 255 / 0.14));
    padding-top: 16px;
  }

  summary {
    cursor: pointer;
    list-style: none;
    opacity: 0.8;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  .packs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 10px;
    margin: 14px 0 10px;
  }

  .pack {
    display: grid;
    gap: 2px;
    padding: 12px 14px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--sx-line, rgb(255 255 255 / 0.3));
    text-align: left;
  }

  .pack-main {
    font-weight: 500;
  }

  .pack:hover:not(:disabled) {
    background: rgb(255 255 255 / 0.08);
  }

  .pack:disabled,
  .choose:disabled,
  .quiet:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .failed {
    color: var(--sx-accent);
  }
</style>
