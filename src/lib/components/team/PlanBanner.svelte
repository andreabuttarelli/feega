<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { Button } from '$lib/components/ui/button';
  import { Notice } from '$lib/components/ui/notice';
  import { BILLING_PATH } from '$lib/billing-path';
  import { CLOUD_CURRENCY_SYMBOL, CLOUD_PRICES, CloudInterval } from '$lib/cloud-pricing';
  import { checkoutLink } from '$lib/settings/billing-links';
  import { TeamPlan, type PlanView } from '$lib/team/plan';

  let { plan, canPay, seatsNeeded = null }: { plan: PlanView; canPay: boolean; seatsNeeded?: number | null } = $props();

  const PRICE = CLOUD_PRICES[CloudInterval.Monthly].perMonth;
  const money = (amount: number) => `${CLOUD_CURRENCY_SYMBOL}${amount}`;

  let opening = $state(false);
  let failed = $state(false);

  const showStart = $derived(canPay && (plan.plan === TeamPlan.NeedsPayment || seatsNeeded !== null));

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

{#if seatsNeeded !== null}
  <Notice tone="error">
    <strong data-testid="seats-required-title">{$_('app.team.seats.title', { values: { price: money(PRICE) } })}</strong>
    <br />
    {$_('app.team.seats.body', { values: { count: seatsNeeded, total: money(PRICE * seatsNeeded) } })}
  </Notice>
{/if}

<section class="banner" data-testid="plan-banner" data-plan={plan.plan}>
  <div class="text">
    {#if plan.plan === TeamPlan.Solo}
      <h2>{$_('app.team.plan.solo.title')}</h2>
      <p>{$_('app.team.plan.solo.body', { values: { price: money(PRICE) } })}</p>
    {:else if plan.plan === TeamPlan.FreeTeam}
      <h2>{$_('app.team.plan.free.title')}</h2>
      <p>{$_('app.team.plan.free.body')}</p>
    {:else if plan.plan === TeamPlan.Team}
      <h2>{$_('app.team.plan.team.title')}</h2>
      <p>{$_('app.team.plan.team.body', { values: { count: plan.editors, price: money(PRICE) } })}</p>
    {:else}
      <h2>{$_('app.team.plan.needs.title')}</h2>
      <p data-testid="plan-needs-body">{$_(canPay ? 'app.team.plan.needs.body' : 'app.team.plan.needs.bodyMember', { values: { count: plan.editors } })}</p>
    {/if}
    {#if plan.pastDue}<p class="warn">{$_('app.team.plan.pastDue')}</p>{/if}
    {#if failed}<p class="warn" role="alert">{$_('app.team.plan.checkoutFailed')}</p>{/if}
    {#if !canPay && (plan.plan === TeamPlan.NeedsPayment || seatsNeeded !== null)}<p class="warn">{$_('app.team.plan.askOwner')}</p>{/if}
  </div>

  {#if canPay}
    <div class="actions">
      {#if showStart}
        <Button onclick={start} disabled={opening} data-testid="plan-start">{opening ? $_('app.team.plan.starting') : plan.plan === TeamPlan.NeedsPayment ? $_('app.team.plan.startCount', { values: { count: plan.editors, price: money(PRICE) } }) : $_('app.team.plan.start')}</Button>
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
