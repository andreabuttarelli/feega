<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { Button } from '$lib/components/ui/button';
  import { Notice } from '$lib/components/ui/notice';
  import { BILLING_PATH, PLANS_PATH } from '$lib/billing-path';
  import { cloudFrom } from '$lib/cloud-from';
  import { CloudInterval } from '$lib/cloud-pricing';
  import type { Currency } from '../../../../packages/pricing/src/currency';
  import { formatMoney, priceOf } from '../../../../packages/pricing/src/prices';
  import { TeamPlan, type PlanView } from '$lib/team/plan';

  let { plan, canPay, currency, refused = false }: { plan: PlanView; canPay: boolean; currency: Currency; refused?: boolean } = $props();

  const TEXT: Record<TeamPlan, string> = {
    [TeamPlan.Solo]: 'solo',
    [TeamPlan.FreeTeam]: 'free',
    [TeamPlan.Team]: 'team',
    [TeamPlan.Cloud]: 'cloud',
    [TeamPlan.NeedsPayment]: 'needs'
  };

  const needsPlan = $derived(plan.plan === TeamPlan.NeedsPayment || refused);
  const values = $derived({
    count: plan.editors,
    price: plan.plan === TeamPlan.Team ? formatMoney(priceOf(currency, CloudInterval.Monthly).perMonth, currency) : cloudFrom(currency)
  });
</script>

{#if refused}
  <Notice tone="error">
    <strong data-testid="seats-required-title">{$_('app.team.seats.title')}</strong>
    <br />
    {$_('app.team.seats.body', { values: { price: cloudFrom(currency) } })}
  </Notice>
{/if}

<section class="banner" data-testid="plan-banner" data-plan={plan.plan}>
  <div class="text">
    <h2>{$_(`app.team.plan.${TEXT[plan.plan]}.title`)}</h2>
    <p>{$_(`app.team.plan.${TEXT[plan.plan]}.body`, { values })}</p>
    {#if plan.pastDue}<p class="warn">{$_('app.team.plan.pastDue')}</p>{/if}
    {#if !canPay && needsPlan}<p class="warn">{$_('app.team.plan.askOwner')}</p>{/if}
  </div>
  {#if canPay}
    <div class="actions">
      {#if needsPlan}
        <Button href={PLANS_PATH} data-testid="plan-start">{$_('app.team.plan.start')}</Button>
      {/if}
      <Button variant="secondary" href={BILLING_PATH}>{$_('app.team.plan.manage')}</Button>
    </div>
  {/if}
</section>

<style>
  .banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--ui-space-4);
    margin-bottom: var(--ui-space-4);
    padding: var(--ui-space-4) var(--ui-space-5, 20px);
    border-radius: var(--ui-radius-md);
    background: var(--ui-sunken, var(--ui-input));
  }

  .banner[data-plan='needs_payment'] {
    box-shadow: inset 0 0 0 1px var(--ui-danger);
  }

  .text {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-1);
    max-width: 60ch;
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-xl);
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  p {
    margin: 0;
    font-size: var(--ui-type-body);
    color: var(--ui-text-secondary);
    line-height: 1.45;
  }

  .warn {
    color: var(--ui-danger);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
  }
</style>
