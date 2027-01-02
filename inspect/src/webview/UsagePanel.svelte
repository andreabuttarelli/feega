<script lang="ts">
  import type { AiCredits } from '../messages';
  import type { AcpAgent } from '../host/ai/acp-agents';
  import { UseGroup } from '../host/usage/credit-use';
  import type { UsageReport } from '../host/usage/usage-desk';
  import { ChartStyle } from '../host/data/dashboard-spec';
  import RailPopover from './RailPopover.svelte';
  import CtaButton from './CtaButton.svelte';
  import Segmented from './Segmented.svelte';
  import DashChart from './DashChart.svelte';
  import UsageMeter from './UsageMeter.svelte';
  import { CtaLook } from './cta-look';
  import { creditsOfferOf, creditsUsedPercent, markOf } from './ai-view';
  import { RowNote, clockText, dayText, moneyText, periodText, providerRows, resetText, toneOf, type ProviderRow } from './usage-view';

  type Props = { report: UsageReport; credits: AiCredits | null; agents: AcpAgent[]; signedIn: boolean; by: UseGroup; onclose: () => void; onbuy: () => void; onsignin: () => void; onperiod: (by: UseGroup) => void };

  let { report, credits, agents, signedIn, by, onclose, onbuy, onsignin, onperiod }: Props = $props();

  const PERIODS = Object.values(UseGroup).map((value) => ({ value, label: value }));

  const NOTES: Record<RowNote, (label: string) => string> = {
    [RowNote.AfterChat]: (label) => `limits show once a chat with ${label} is open`,
    [RowNote.AfterAnswer]: (label) => `cost shows after ${label} answers`,
    [RowNote.NotShared]: () => 'this provider does not share its usage',
    [RowNote.NoLimits]: () => 'no limits to show for this account',
    [RowNote.SignedOut]: () => 'signed out, sign in to see its limits'
  };

  const opener = document.activeElement as HTMLElement | null;
  const now = Date.now();

  const rows = $derived(providerRows(agents, report, now));
  const percent = $derived(creditsUsedPercent(credits));
  const topUp = $derived(percent === null ? 0 : Math.max(0, (credits?.balance ?? 0) - (credits?.monthly ?? 0)));
  const renews = $derived(credits?.renewsAt ? `renews ${dayText(credits.renewsAt.slice(0, 10))}` : '');
  const buyWords = $derived(percent === null ? (creditsOfferOf(credits)?.label.toLowerCase() ?? 'see plans') : 'buy credits');

  function closed() {
    onclose();
    opener?.focus();
  }

  const costWords = ({ cost }: ProviderRow): string => `estimated cost ${Object.entries(cost!.amounts).map(([currency, amount]) => moneyText(amount, currency)).join(', ')} since ${dayText(cost!.since)}`;
</script>

<RailPopover label="usage" testid="usage-panel" onclose={closed}>
  <h2>usage</h2>
  <div class="list">
    <section class="block" data-testid="usage-provider">
      <div class="top">
        {@render mark('feega', 'Feega')}
        <span class="name">Feega</span>
        {#if signedIn && credits?.enabled}<span class="figure">{credits.balance.toLocaleString()} credits left</span>{/if}
      </div>
      {#if !signedIn}
        <div class="action">
          <p class="note">sign in to see your credits</p>
          <CtaButton look={CtaLook.Main} data-testid="usage-signin" onclick={onsignin}>sign in</CtaButton>
        </div>
      {:else if credits}
        {#if !credits.enabled}<p class="note">no Feega AI credits</p>{/if}
        {#if percent !== null}<UsageMeter meter={{ label: 'monthly credits', percent, tone: toneOf(percent) }} detail={renews} />{/if}
        {#if topUp > 0}<p class="note">includes {topUp.toLocaleString()} top-up credits</p>{/if}
        {#if report.use}
          <div class="head">
            <span>credits used</span>
            <div class="periods"><Segmented options={PERIODS} value={by} label="Period" testid="usage-period" onpick={onperiod} /></div>
          </div>
          <div class="graph" data-testid="usage-graph">
            <DashChart labels={report.use.periods.map(({ start }) => periodText(start, report.use!.by))} series={[{ name: 'credits', values: report.use.periods.map((each) => each.credits) }]} chart={ChartStyle.Bar} title="Feega credits used" />
          </div>
        {/if}
        <CtaButton data-testid="usage-buy" onclick={onbuy}>{buyWords}</CtaButton>
      {/if}
    </section>
    {#each rows as row (row.id)}
      <section class="block" class:quiet={row.meters.length === 0 && !row.cost} data-testid="usage-provider">
        <div class="top">
          {@render mark(row.id, row.label)}
          <span class="name">{row.label}</span>
          {#if row.at}<span class="aside">as of {clockText(row.at)}</span>{/if}
        </div>
        {#each row.meters as meter (meter.label)}<UsageMeter {meter} detail={meter.resetsAt ? resetText(meter.resetsAt, now) : ''} />{/each}
        {#if row.cost}<p class="cost">{costWords(row)}</p>{/if}
        {#if row.note}<p class="note">{NOTES[row.note](row.label)}</p>{/if}
      </section>
    {/each}
  </div>
</RailPopover>

{#snippet mark(id: string, label: string)}
  {@const found = markOf(id, label)}
  {#if found.logo}
    <svg class="mark" viewBox={found.logo.viewBox} fill="currentColor" aria-hidden="true"><path d={found.logo.path} /></svg>
  {:else}
    <span class="mark initial" aria-hidden="true">{found.initial}</span>
  {/if}
{/snippet}

<style>
  h2 { margin: 4px 6px 8px; font-size: 20px; font-weight: 600; }
  .list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .block { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 10px 14px; border-radius: var(--sh-r-row); background: var(--sh-hover); }
  .block.quiet { gap: 0; padding-block: 4px; background: none; }
  .top { display: flex; flex-wrap: wrap; align-items: center; column-gap: 10px; min-height: 22px; }
  .mark { flex: none; width: 18px; height: 18px; }
  .initial { display: inline-grid; place-items: center; border-radius: 50%; background: var(--sh-raised); font-size: 11px; }
  .name { flex: 1; font-size: 15px; white-space: nowrap; }
  .figure { font-size: 15px; font-variant-numeric: tabular-nums; }
  .aside { color: var(--ui-text-3); font-size: 12px; }
  p { margin: 0; font-size: 13px; }
  .note { color: var(--ui-text-3); }
  .quiet .note { padding-left: 28px; }
  .action { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .action :global(.cta) { flex: none; white-space: nowrap; }
  .head { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; margin-top: 4px; font-size: 13px; }
  .periods { --seg-text: 13px; --seg-h: 30px; }
  .graph :global(.plot) { height: 104px; min-height: 104px; aspect-ratio: auto; }
  .block :global(.cta) { height: 32px; padding: 0 14px; font-size: 13px; }
</style>
