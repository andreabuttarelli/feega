<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { Notice } from '$lib/components/ui/notice';
  import { ANNUAL_SAVING_PERCENT, CloudInterval } from '$lib/cloud-pricing';
  import { Currency } from '../../../../../packages/pricing/src/currency';
  import { currencyCookie } from '../../../../../packages/pricing/src/cookie';
  import { formatMoney, priceOf } from '../../../../../packages/pricing/src/prices';
  import { CheckoutOutcome } from '$lib/billing-path';
  import CreditsPage from './CreditsPage.svelte';
  import { BillingBusy as Busy, BillingLinkError, checkoutLink, confirmCredits, portalLink, type BillingLinkResult } from '$lib/settings/billing-links';
  import { BillingPlan } from '$lib/billing-plan';
  import type { load as sectionLoad } from '$lib/server/settings/pages/billing';
  import { invalidateAll } from '$app/navigation';
  import { SubscriptionChange, SubscriptionState } from '$lib/subscription';
  import { applyOf, previewOf, type ChangeKind, type ChangePreview } from '$lib/settings/subscription-api';
  import { formatAmount, formatDay } from './billing-format';
  import PixelBand from './PixelBand.svelte';
  import '../../../../../packages/site-theme/tokens.css';

  let { data, outcome = CheckoutOutcome.None, sessionId = null }: { data: Awaited<ReturnType<typeof sectionLoad>>; outcome?: CheckoutOutcome; sessionId?: string | null } = $props();

  let confirming = $state(Boolean(sessionId));

  $effect(() => {
    if (sessionId) {
      void confirmCredits(sessionId)
        .then(() => invalidateAll())
        .finally(() => (confirming = false));
    }
  });

  const INCLUDES = ['include1', 'include2', 'include3', 'include4'] as const;
  const EDITOR_LINES = ['editorLine1', 'editorLine2', 'editorLine3'] as const;
  const QUESTIONS = ['faq1', 'faq2', 'faq3', 'faq4'] as const;
  const INTERVAL_UNIT = { [CloudInterval.Monthly]: 'perEditorBilledMonthly', [CloudInterval.Annual]: 'perEditorBilledYearly' } as const;
  const INTERVALS = [CloudInterval.Monthly, CloudInterval.Annual] as const;

  let showPro = $state(false);
  let interval = $state(CloudInterval.Annual);
  let chosen = $state<Currency | null>(null);
  let busy = $state(Busy.Idle);
  let failure = $state<BillingLinkError | null>(null);

  const STATE_KEY: Record<SubscriptionState, string> = {
    [SubscriptionState.Free]: 'statusActive',
    [SubscriptionState.Trial]: 'statusTrial',
    [SubscriptionState.Active]: 'statusActive',
    [SubscriptionState.PastDue]: 'statusPastDue',
    [SubscriptionState.Locked]: 'statusLocked',
    [SubscriptionState.Canceled]: 'statusCanceled'
  };
  const WARNING_STATES: readonly SubscriptionState[] = [SubscriptionState.PastDue, SubscriptionState.Locked, SubscriptionState.Canceled];
  const OTHER_INTERVAL = { [CloudInterval.Monthly]: CloudInterval.Annual, [CloudInterval.Annual]: CloudInterval.Monthly } as const;

  let asked = $state<{ kind: ChangeKind; preview: ChangePreview } | null>(null);
  let changeFailed = $state(false);

  const sub = $derived(data.subscription ?? null);
  const subState = $derived(sub?.entitlements.state ?? null);
  const subWarns = $derived(subState !== null && (WARNING_STATES.includes(subState) || !!sub?.entitlements.endsAt));
  const endsAt = $derived(sub?.entitlements.endsAt ?? data.endsAt);
  const isEnding = $derived(!!sub?.entitlements.endsAt && subState !== SubscriptionState.Canceled);
  const isCloud = $derived(data.plan === BillingPlan.Cloud);
  const currency = $derived(chosen ?? data.currency);
  const price = $derived(priceOf(currency, interval));
  const canSwitch = $derived(!isCloud && data.currencies.length > 1);
  const status = $derived(subState ? (isEnding ? 'statusEnding' : STATE_KEY[subState]) : data.pastDue ? 'statusPastDue' : data.endsAt ? 'statusEnding' : 'statusActive');
  const badge = $derived(
    [$_('app.settings.billing.currentPlan'), $_(`app.settings.billing.${status}`), sub?.entitlements.trialDaysLeft != null ? $_('app.settings.billing.trialDaysLeft', { values: { count: sub.entitlements.trialDaysLeft } }) : null]
      .filter(Boolean)
      .join(' · ')
  );
  function bandLabel(line: { first: number; last: number | null; count: number; perEditor: number }): string {
    const range = line.last === null ? `${line.first}+` : line.last === line.first ? `${line.first}` : `${line.first}–${line.last}`;
    const each = line.perEditor === 0 ? $_('app.settings.billing.bandFree') : $_('app.settings.billing.bandEach', { values: { count: line.count, amount: formatAmount(line.perEditor, sub?.currency ?? currency), unit: $_(sub?.interval === CloudInterval.Annual ? 'app.settings.billing.perYear' : 'app.settings.billing.perMonth') } });

    return `${$_('app.settings.billing.bandEditors', { values: { range } })} · ${each}`;
  }
  const money = (amount: number) => formatMoney(amount, currency);
  const billedIn = $derived($_('app.settings.billing.billedIn', { values: { currency } }));

  function choose(option: Currency) {
    chosen = option;
    document.cookie = currencyCookie(option, location.hostname);
  }

  async function go(kind: Busy, open: () => Promise<BillingLinkResult>) {
    busy = kind;
    failure = null;
    const link = await open();
    if (link.url && link.currency && link.currency !== currency) {
      chosen = link.currency;
      failure = BillingLinkError.CurrencyChanged;
      busy = Busy.Idle;
      return;
    }
    if (link.url) {
      window.location.assign(link.url);
      return;
    }
    failure = link.error ?? BillingLinkError.Unavailable;
    busy = Busy.Idle;
  }

  async function ask(kind: ChangeKind) {
    busy = Busy.Change;
    changeFailed = false;
    const result = await previewOf(kind);
    busy = Busy.Idle;
    if (result.preview) {
      asked = { kind, preview: result.preview };
      return;
    }
    changeFailed = true;
  }

  async function confirm() {
    if (!asked) {
      return;
    }
    busy = Busy.Change;
    const result = await applyOf(asked.kind);
    changeFailed = !!result.error;
    if (!result.error) {
      asked = null;
      await invalidateAll();
    }
    busy = Busy.Idle;
  }

  const switchInterval = () => (sub?.interval ? ask({ change: SubscriptionChange.Interval, interval: OTHER_INTERVAL[sub.interval] }) : undefined);
  const upgrade = () => go(Busy.Checkout, () => checkoutLink(interval, currency));
  const manage = () => go(Busy.Portal, portalLink);
</script>

{#if outcome === CheckoutOutcome.Paid}
  <Notice tone="success">{$_('app.settings.billing.paid')}</Notice>
{:else if outcome === CheckoutOutcome.Canceled}
  <Notice>{$_('app.settings.billing.canceled')}</Notice>
{/if}
{#if failure}
  <Notice tone="error">{$_(`app.settings.billing.error.${failure}`)}</Notice>
{/if}
{#if !data.canManage && (!data.credits || showPro)}
  <Notice>{$_('app.settings.billing.ownerOnly')}</Notice>
{/if}

{#if data.credits && !showPro}
  <div data-testid="billing-page" data-plan={data.plan}>
    <CreditsPage credits={data.credits} canManage={data.canManage} editors={data.editors} seatsPaid={data.seatsPaid} access={data.access} loading={confirming} machinesStopAt={data.machinesStopAt} cloudPrice={money(priceOf(currency, CloudInterval.Monthly).perMonth)} onSeePlans={() => (showPro = true)} onManage={manage} />
  </div>
{:else}
<div class="billing" data-testid="billing-page" data-plan={data.plan}>
  {#if data.creditsOff && !data.credits}
    <p class="off" data-testid="credits-off">{$_('app.settings.billing.cpOff')}</p>
  {/if}
  {#if data.credits}
    <button type="button" class="link" onclick={() => (showPro = false)} data-testid="billing-back">{$_('app.settings.billing.cpBack')}</button>
  {/if}
  {#if isCloud}
    <article class="plan current" data-testid="billing-current">
      <div class="strip pixels" aria-hidden="true"><PixelBand /></div>
      <div class="title">
        <h3>{$_('app.settings.billing.planCloud')}</h3>
        <span class="badge" class:warn={data.pastDue || !!data.endsAt || subWarns} data-testid="subscription-status">
          {badge}
        </span>
      </div>

      {#if data.interval && !sub}
        <p class="price" data-testid="billing-price">
          <span class="amount">{money(priceOf(currency, data.interval).perMonth)}</span>
          <span class="unit">{$_(`app.settings.billing.${INTERVAL_UNIT[data.interval]}`)} · {billedIn}</span>
        </p>
      {/if}

      <dl class="facts">
        <div>
          <dt>{$_('app.settings.billing.seatsOfEditors')}</dt>
          <dd data-testid="billing-seats">{data.seatsPaid} / {data.editors}</dd>
        </div>
        <div>
          <dt>{endsAt ? $_('app.settings.billing.endsOn') : $_('app.settings.billing.renews')}</dt>
          <dd data-testid="billing-renewal">{formatDay(endsAt ?? data.renewsAt) ?? $_('app.settings.billing.noRenewal')}</dd>
        </div>
      </dl>

      {#if subState === SubscriptionState.PastDue}
        <p class="note" data-testid="subscription-banner">{$_('app.settings.billing.graceNote', { values: { date: formatDay(sub?.entitlements.graceEndsAt ?? null) ?? '' } })}</p>
      {:else if subState === SubscriptionState.Locked}
        <p class="note" data-testid="subscription-banner">{$_('app.settings.billing.lockedNote')}</p>
      {:else if subState === SubscriptionState.Canceled}
        <p class="note" data-testid="subscription-banner">{$_('app.settings.billing.canceledNote', { values: { date: formatDay(sub?.entitlements.endsAt ?? null) ?? '' } })}</p>
      {:else if data.pastDue}
        <p class="note">{$_('app.settings.billing.pastDueNote')}</p>
      {:else if data.endsAt}
        <p class="note">{$_('app.settings.billing.endingNote')}</p>
      {/if}

      {#if sub}
        <dl class="facts" data-testid="subscription-facts">
          <div>
            <dt>{$_('app.settings.billing.nextInvoice')}</dt>
            <dd data-testid="subscription-next">
              {#if sub.renewsAt && !sub.entitlements.endsAt}{formatDay(sub.renewsAt)}{:else}{$_('app.settings.billing.noInvoice')}{/if}
            </dd>
          </div>
          <div>
            <dt>{$_('app.settings.billing.editorsBilled')}</dt>
            <dd data-testid="subscription-editors">{sub.editorsBilled}</dd>
          </div>
          {#if sub.pendingInterval}
            <div>
              <dt>{$_('app.settings.billing.switching')}</dt>
              <dd data-testid="subscription-pending">{$_(`app.settings.billing.${sub.pendingInterval}`)} · {formatDay(sub.renewsAt)}</dd>
            </div>
          {/if}
        </dl>

        {#if sub.bands.length}
          <dl class="facts lines" data-testid="subscription-bands">
            {#each sub.bands as line (line.first)}
              <div>
                <dt>{bandLabel(line)}</dt>
                <dd>{formatAmount(line.subtotal, sub.currency ?? currency)}</dd>
              </div>
            {/each}
          </dl>
        {/if}

        <div class="editors" data-testid="subscription-editor-list">
          <h4>{$_('app.settings.billing.whoIsBilled')}</h4>
          {#each sub.editors as editor (editor.userId)}
            <p><span>{editor.name ?? editor.email}</span> <span class="role">{editor.role}</span></p>
          {/each}
          <a href="/app/team">{$_('app.settings.billing.manageTeam')}</a>
        </div>
      {/if}

      <div class="action">
        {#if data.canManage}
          <button type="button" class="cta" disabled={busy !== Busy.Idle} onclick={manage} data-testid="billing-manage">
            {busy === Busy.Portal ? $_('app.settings.billing.managing') : $_('app.settings.billing.manage')}
          </button>
        {:else}
          <p class="hint">{$_('app.settings.billing.askOwner')}</p>
        {/if}
      </div>

      {#if asked}
        <div class="confirm" data-testid="subscription-confirm">
          <p class="note">
            {$_('app.settings.billing.invoiceGoes', { values: { from: formatAmount(asked.preview.from, asked.preview.currency), to: formatAmount(asked.preview.to, asked.preview.currency) } })}
            {#if asked.preview.effectiveAt}{$_('app.settings.billing.takesEffect', { values: { date: formatDay(asked.preview.effectiveAt) ?? '' } })}{/if}
          </p>
          <div class="action">
            <button type="button" class="cta" disabled={busy !== Busy.Idle} onclick={confirm} data-testid="subscription-confirm-button">{$_('app.settings.billing.confirm')}</button>
            <button type="button" class="link" disabled={busy !== Busy.Idle} onclick={() => (asked = null)} data-testid="subscription-dismiss">{$_('app.settings.billing.dismiss')}</button>
          </div>
        </div>
      {/if}
      {#if changeFailed}
        <p class="note" role="alert">{$_('app.settings.billing.error.unavailable')}</p>
      {/if}
      {#if data.canManage && sub}
        <div class="subactions" data-testid="subscription-actions">
          {#if sub.interval}
            <button type="button" class="link" disabled={busy !== Busy.Idle} onclick={switchInterval} data-testid="subscription-switch">
              {$_(sub.interval === CloudInterval.Monthly ? 'app.settings.billing.switchToAnnual' : 'app.settings.billing.switchToMonthly')}
            </button>
          {/if}
          {#if isEnding}
            <button type="button" class="link" disabled={busy !== Busy.Idle} onclick={() => ask({ change: SubscriptionChange.Resume })} data-testid="subscription-resume">{$_('app.settings.billing.resume')}</button>
          {:else if subState !== SubscriptionState.Canceled}
            <button type="button" class="link" disabled={busy !== Busy.Idle} onclick={() => ask({ change: SubscriptionChange.Cancel })} data-testid="subscription-cancel">{$_('app.settings.billing.cancelPlan')}</button>
          {/if}
        </div>
      {/if}

      <ul data-testid="billing-includes">
        {#each INCLUDES as item (item)}<li>{$_(`app.settings.billing.${item}`)}</li>{/each}
      </ul>
    </article>

    {#if data.canManage && !sub}
      <div class="downgrade">
        <button type="button" class="link" disabled={busy !== Busy.Idle} onclick={manage} data-testid="billing-downgrade">{$_('app.settings.billing.downgrade')}</button>
        <p>{$_('app.settings.billing.downgradeHint')}</p>
      </div>
    {/if}
  {:else}
    {#if canSwitch}
      <div class="toggle" role="group" aria-label={$_('app.settings.billing.currencyLabel')}>
        {#each data.currencies as option (option)}
          <button type="button" class:on={currency === option} aria-pressed={currency === option} onclick={() => choose(option)} data-testid="currency-{option}">{option}</button>
        {/each}
      </div>
    {/if}

    <div class="toggle" role="group" aria-label={$_('app.settings.billing.intervalLabel')}>
      {#each INTERVALS as option (option)}
        <button type="button" class:on={interval === option} aria-pressed={interval === option} onclick={() => (interval = option)} data-testid="interval-{option}">
          {$_(`app.settings.billing.${option}`)}
          {#if option === CloudInterval.Annual}<em>{$_('app.settings.billing.save', { values: { percent: ANNUAL_SAVING_PERCENT } })}</em>{/if}
        </button>
      {/each}
    </div>

    <div class="plans">
      <article class="plan" data-testid="billing-plan">
        <div class="strip terminal" aria-hidden="true"><span>$</span>npx feega</div>
        <div class="title">
          <h3>{$_('app.settings.billing.planFree')}</h3>
          <span class="badge">{$_('app.settings.billing.current')}</span>
        </div>
        <p class="for">{$_('app.settings.billing.editorFor')}</p>
        <p class="price"><span class="amount">{money(0)}</span> <span class="unit">{$_('app.settings.billing.editorUnit')}</span></p>
        <div class="action"><span class="cta outline">{$_('app.settings.billing.editorCta')}</span></div>
        <p class="start">{$_('app.settings.billing.freeLine')}</p>
        <ul>
          {#each EDITOR_LINES as item (item)}<li>{$_(`app.settings.billing.${item}`)}</li>{/each}
        </ul>
      </article>

      <article class="plan" data-testid="billing-upgrade">
        <div class="strip pixels" aria-hidden="true"><PixelBand /></div>
        <div class="title">
          <h3>{$_('app.settings.billing.planCloud')}</h3>
        </div>
        <p class="for">{$_('app.settings.billing.cloudFor')}</p>
        <p class="price" data-testid="billing-price">
          <span class="amount">{money(price.perMonth)}</span>
          <span class="unit">{$_('app.settings.billing.perEditorMonth')}</span>
        </p>
        <div class="action">
          <button type="button" class="cta" disabled={!data.canManage || busy !== Busy.Idle} onclick={upgrade} data-testid="billing-upgrade-button">
            {busy === Busy.Checkout ? $_('app.settings.billing.upgrading') : $_('app.settings.billing.upgrade')}
          </button>
        </div>
        <p class="start">
          {interval === CloudInterval.Annual
            ? $_('app.settings.billing.billedYearly', { values: { amount: money(price.perYear) } })
            : $_('app.settings.billing.billedMonthly')}
          <span data-testid="billing-currency">{billedIn}</span>
        </p>
        <ul data-testid="billing-includes">
          {#each INCLUDES as item (item)}<li>{$_(`app.settings.billing.${item}`)}</li>{/each}
        </ul>
      </article>
    </div>

    <dl class="summary">
      <div>
        <dt>{$_('app.settings.billing.editors')}</dt>
        <dd>{data.editors}</dd>
      </div>
      <div>
        <dt>{$_('app.settings.billing.seatsPaid')}</dt>
        <dd>{data.seatsPaid}</dd>
      </div>
      <div>
        <dt>{$_('app.settings.billing.renews')}</dt>
        <dd>{$_('app.settings.billing.noRenewal')}</dd>
      </div>
    </dl>
  {/if}

  <section class="faq" data-testid="billing-faq">
    <h3>{$_('app.settings.billing.faqTitle')}</h3>
    <div class="list">
      {#each QUESTIONS as item, index (item)}
        <details open={index === 0}>
          <summary><span>{$_(`app.settings.billing.${item}q`)}</span><span aria-hidden="true">+</span></summary>
          <p>{$_(`app.settings.billing.${item}a`)}</p>
        </details>
      {/each}
    </div>
  </section>
</div>
{/if}

<style>
  :global(:root[data-theme='light']) .billing {
    --sx-bg: #fff;
    --sx-ink: #141312;
    --sx-ink-2: #5c5953;
    --sx-ink-3: #74716a;
    --sx-line: #e3e0da;
    --sx-line-strong: #bdb9b1;
    --sx-tint-grey: #f1efeb;
    --sx-grey-1: #f1efeb;
    --sx-hover: rgb(0 0 0 / 0.05);
    --sx-pill: rgb(0 0 0 / 0.07);
  }

  @media (prefers-color-scheme: light) {
    :global(:root:not([data-theme='dark'])) .billing {
      --sx-bg: #fff;
      --sx-ink: #141312;
      --sx-ink-2: #5c5953;
      --sx-ink-3: #74716a;
      --sx-line: #e3e0da;
      --sx-line-strong: #bdb9b1;
      --sx-tint-grey: #f1efeb;
      --sx-grey-1: #f1efeb;
      --sx-hover: rgb(0 0 0 / 0.05);
      --sx-pill: rgb(0 0 0 / 0.07);
    }
  }

  .off {
    color: var(--sx-ink-2);
  }

  .billing {
    display: flex;
    flex-direction: column;
    gap: 24px;
    margin-top: 16px;
    color: var(--sx-ink);
    font-size: var(--sx-fs-small);
    line-height: 1.45;
  }

  p {
    margin: 0;
  }

  .toggle {
    display: inline-flex;
    align-self: center;
    gap: 4px;
    padding: 4px;
    border-radius: 999px;
    background: var(--sx-pill);
  }

  .toggle button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 18px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .toggle button.on {
    background: var(--sx-ink);
    color: var(--sx-bg);
  }

  .toggle em {
    font-style: normal;
    font-size: 13px;
    color: var(--sx-accent);
  }

  .plans {
    display: grid;
    gap: 16px;
  }

  .plan {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 28px 24px;
    border-radius: var(--sx-radius-lg);
    background: var(--sx-bg);
    color: var(--sx-ink);
  }

  .plan.current {
    box-shadow: inset 0 0 0 1px var(--sx-accent);
  }

  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 16px;
    margin: 0;
  }

  .facts dt {
    font-size: 13px;
    opacity: 0.65;
  }

  .facts dd {
    margin: 4px 0 0;
    font-size: var(--sx-fs-lead);
    letter-spacing: -0.02em;
  }

  .plan.current .note {
    padding: 12px 14px;
    border-radius: var(--sx-radius-md);
    background: var(--sx-tint-accent);
    box-shadow: inset 0 0 0 1px var(--sx-accent);
  }

  .plan.current .hint {
    opacity: 0.7;
  }

  .downgrade {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 16px;
    padding: 0 24px;
    font-size: 13px;
    opacity: 0.7;
  }

  .editors {
    display: grid;
    gap: 8px;
  }

  .editors h4 {
    margin: 0;
    font-size: 13px;
    font-weight: 400;
    opacity: 0.65;
  }

  .editors p {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }

  .editors .role {
    opacity: 0.65;
  }

  .editors a {
    color: var(--sx-accent);
  }

  .facts.lines {
    grid-template-columns: 1fr;
    gap: 8px;
    opacity: 0.8;
  }

  .facts.lines div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }

  .facts.lines dd {
    margin: 0;
    font-size: inherit;
  }

  .confirm {
    display: grid;
    gap: 12px;
  }

  .confirm .action {
    align-items: center;
    gap: 20px;
  }

  .subactions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
  }

  .editors,
  .facts.lines {
    max-width: 480px;
  }

  .link {
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .link:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .link:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .strip {
    height: 140px;
    margin: -12px -12px 8px;
    border-radius: var(--sx-radius-md);
    background: #111;
  }

  .strip.pixels {
    padding: 12px;
  }

  .strip.terminal {
    display: flex;
    align-items: center;
    padding: 0 20px;
    font-family: var(--sx-mono);
    font-size: 14px;
    color: rgba(240, 238, 233, 0.8);
  }

  .strip.terminal span {
    margin-right: 10px;
    color: var(--sx-accent);
  }

  .title {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }

  h3 {
    margin: 0;
    font-size: 26px;
    letter-spacing: -0.04em;
    font-weight: 400;
  }

  .badge {
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--sx-tint-accent);
    box-shadow: inset 0 0 0 1px var(--sx-accent);
    color: var(--sx-accent);
    font-size: 13px;
  }

  .badge.warn {
    background: transparent;
    color: var(--sx-accent-soft);
    box-shadow: inset 0 0 0 1px var(--sx-accent-soft);
  }

  .for {
    margin: -8px 0 8px;
    opacity: 0.7;
  }

  .price {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 8px;
  }

  .amount {
    font-size: 48px;
    white-space: nowrap;
    line-height: 1;
    letter-spacing: -0.05em;
  }

  .unit {
    font-size: 18px;
    opacity: 0.65;
  }

  .action {
    display: flex;
  }

  .cta {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    min-height: 48px;
    padding: 0 24px;
    border: 0;
    border-radius: 100px;
    background: var(--sx-accent);
    color: #fff;
    font: inherit;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.02em;
    cursor: pointer;
    transition: background 0.2s ease;
  }

  .cta.outline {
    background: transparent;
    box-shadow: inset 0 0 0 1px rgba(240, 238, 233, 0.4);
    cursor: default;
  }

  .cta:hover:not(:disabled):not(.outline) {
    background: #ff6a26;
  }

  .cta:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .cta:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 3px;
  }

  .start {
    display: grid;
    gap: 8px;
    align-content: start;
    color: #fff;
  }

  .start .note {
    padding: 12px 14px;
    border-radius: var(--sx-radius-md);
    background: var(--sx-tint-accent);
    box-shadow: inset 0 0 0 1px var(--sx-accent);
  }

  .start .hint {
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
    border-bottom: 1.5px solid var(--sx-accent);
    border-left: 1.5px solid var(--sx-accent);
    transform: rotate(-45deg);
  }

  .summary {
    display: grid;
    grid-template-columns: 1fr;
    gap: 16px;
    margin: 0;
    padding: 20px 24px;
    border-radius: var(--sx-radius-lg);
    background: var(--sx-bg);
  }

  .summary dt {
    font-size: 13px;
    opacity: 0.65;
  }

  .summary dd {
    margin: 4px 0 0;
    font-size: var(--sx-fs-lead);
    letter-spacing: -0.02em;
  }

  .faq {
    display: grid;
    gap: 24px;
    margin-top: 24px;
    padding: 28px 24px;
    border-radius: var(--sx-radius-lg);
    background: var(--sx-bg);
  }

  .faq h3 {
    font-size: 28px;
    line-height: 1.1;
  }

  details {
    border-top: 1px solid rgba(240, 238, 233, 0.2);
  }

  details:last-child {
    border-bottom: 1px solid rgba(240, 238, 233, 0.2);
  }

  summary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    min-height: 56px;
    list-style: none;
    cursor: pointer;
    font-size: 18px;
  }

  summary span:first-child {
    text-transform: lowercase;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  details[open] summary span:last-child {
    transform: rotate(45deg);
  }

  details p {
    padding-bottom: 20px;
    max-width: 640px;
    opacity: 0.7;
  }

  @media (min-width: 810px) {
    .plans {
      grid-template-columns: 1fr 1fr;
    }

    .plan {
      display: grid;
      grid-row: span 7;
      grid-template-rows: subgrid;
      align-content: start;
      padding: 40px;
    }

    .summary {
      grid-template-columns: repeat(3, 1fr);
    }

    .faq {
      grid-template-columns: 1fr 2fr;
      gap: 32px;
      padding: 40px;
    }
  }

  @media (min-width: 1200px) {
    h3 {
      font-size: 30px;
    }

    .amount {
      font-size: 64px;
    }

    .plan {
      padding: 48px;
    }
  }
</style>
