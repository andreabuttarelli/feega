<script lang="ts">
  import { UseGroup } from '../host/usage/credit-use';
  import { ChartStyle } from '../host/data/dashboard-spec';
  import Segmented from './Segmented.svelte';
  import DashChart from './DashChart.svelte';
  import type { UsageChart } from './usage-chart';

  type Props = { chart: UsageChart; by: UseGroup; onpick: (pick: string) => void; onperiod: (by: UseGroup) => void };

  let { chart, by, onpick, onperiod }: Props = $props();

  const PERIODS = Object.values(UseGroup).map((value) => ({ value, label: value }));

  let open = $state(false);

  const total = $derived(chart.choices.find(({ id }) => id === chart.pick)?.value ?? '');
</script>

<section class="block" class:quiet={!open}>
  <button type="button" class="toggle" aria-expanded={open} data-testid="usage-over-time" onclick={() => (open = !open)}>
    <span class="name">usage over time</span>
    {#if !open}<span class="aside">{total}</span>{/if}
    <span class="chevron" class:down={open} aria-hidden="true">›</span>
  </button>
  {#if open}
    <div class="periods"><Segmented options={PERIODS} value={by} label="Period" testid="usage-period" onpick={onperiod} /></div>
    {#if chart.choices.length > 1}
      <div class="choices">
        {#each chart.choices as choice (choice.id)}
          <button type="button" class="choice" aria-pressed={choice.id === chart.pick} data-testid="usage-choice" onclick={() => onpick(choice.id)}>
            {#if choice.colour && chart.pick === 'all'}<i style:background={choice.colour} aria-hidden="true"></i>{/if}
            <span class="label">{choice.label}</span>
            <span class="value">{choice.value}</span>
          </button>
        {/each}
      </div>
    {/if}
    {#if chart.series.length}
      <div class="graph" data-testid="usage-graph">
        <DashChart labels={chart.labels} series={chart.series} chart={ChartStyle.Stacked} title={chart.title} />
      </div>
      {#if chart.series.length > 1 && chart.pick !== 'all'}
        <ul class="kinds">
          {#each chart.series as one (one.name)}
            <li><i style:background={one.colour} aria-hidden="true"></i>{one.name} <b>{one.values.reduce((sum, each) => sum + each, 0).toLocaleString()}</b></li>
          {/each}
        </ul>
      {/if}
    {/if}
    {#each chart.lines as line (line)}<p>{line}</p>{/each}
    {#each chart.notes as note (note)}<p class="note">{note}</p>{/each}
  {/if}
</section>

<style>
  .block { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 10px 14px; border-radius: var(--sh-r-row); background: var(--sh-hover); }
  .block.quiet { padding-block: 4px; background: none; }
  button { border: 0; font: inherit; color: inherit; cursor: pointer; background: none; }
  .toggle { display: flex; align-items: center; gap: 8px; min-height: 22px; padding: 0; text-align: left; }
  .name { flex: 1; font-size: 15px; }
  .aside { color: var(--ui-text-3); font-size: 12px; font-variant-numeric: tabular-nums; }
  .chevron { color: var(--ui-text-3); }
  .chevron.down { transform: rotate(90deg); }
  .periods { --seg-text: 13px; --seg-h: 30px; }
  .choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
  .choice { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: var(--sh-r-row); font-size: 12px; text-align: left; }
  .choice[aria-pressed='true'] { background: var(--sh-raised); }
  i { flex: none; width: 8px; height: 8px; border-radius: 2px; }
  .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .value { color: var(--ui-text-2); font-variant-numeric: tabular-nums; }
  .graph :global(.legend) { display: none; }
  .graph :global(.plot) { height: 120px; min-height: 120px; aspect-ratio: auto; }
  .kinds { display: flex; flex-wrap: wrap; gap: 2px 12px; margin: 0; padding: 0; list-style: none; font-size: 12px; }
  .kinds li { display: inline-flex; align-items: center; gap: 5px; }
  .kinds b { font-weight: 500; font-variant-numeric: tabular-nums; }
  p { margin: 0; font-size: 13px; }
  .note { color: var(--ui-text-3); font-size: 12px; }
</style>
