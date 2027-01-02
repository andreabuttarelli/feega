<script lang="ts">
  import { UseGroup } from '../host/usage/credit-use';
  import { ChartStyle } from '../host/data/dashboard-spec';
  import Segmented from './Segmented.svelte';
  import DashChart from './DashChart.svelte';
  import { ChartReading } from './dashboard-charts';
  import { CACHED_KIND, CHART_ALL, type ChartSeries, type UsageChart } from './usage-chart';

  type Props = { chart: UsageChart; by: UseGroup; onpick: (pick: string) => void; onperiod: (by: UseGroup) => void };

  let { chart, by, onpick, onperiod }: Props = $props();

  const PERIODS = Object.values(UseGroup).map((value) => ({ value, label: value }));

  let withCached = $state(false);

  const kinds = $derived(chart.series.some(({ name }) => name === CACHED_KIND) ? chart.series : []);
  const drawn = $derived(withCached ? chart.series : chart.series.filter(({ name }) => name !== CACHED_KIND));
  const totalOf = ({ values }: ChartSeries) => values.reduce((sum, each) => sum + each, 0).toLocaleString();
</script>

<section class="block">
  {#if chart.choices.length}
    <div class="periods"><Segmented options={PERIODS} value={by} label="Period" testid="usage-period" onpick={onperiod} /></div>
  {/if}
  {#if chart.choices.length > 1}
    <div class="choices">
      {#each chart.choices as choice (choice.id)}
        <button type="button" class="choice" aria-pressed={choice.id === chart.pick} data-testid="usage-choice" onclick={() => onpick(choice.id)}>
          <span class="swatch">{#if choice.colour && chart.pick === CHART_ALL}<i style:background={choice.colour} aria-hidden="true"></i>{/if}</span>
          <span class="label">{choice.label}</span>
          <span class="value">{choice.value}</span>
        </button>
      {/each}
    </div>
  {/if}
  {#if drawn.length}
    <div class="graph" data-testid="usage-graph">
      <DashChart labels={chart.labels} series={drawn} chart={ChartStyle.Line} reading={ChartReading.Ranked} title={chart.title} />
    </div>
  {/if}
  {#if kinds.length}
    <div class="kinds">
      {#each kinds as one (one.name)}
        {#if one.name === CACHED_KIND}
          <button type="button" class="kind" aria-pressed={withCached} data-testid="usage-cached" onclick={() => (withCached = !withCached)}>
            <i class:off={!withCached} style:--c={one.colour} aria-hidden="true"></i>{one.name} <b>{totalOf(one)}</b> <span class="toggle">{withCached ? 'hide' : 'show'}</span>
          </button>
        {:else}
          <span class="kind"><i style:--c={one.colour} aria-hidden="true"></i>{one.name} <b>{totalOf(one)}</b></span>
        {/if}
      {/each}
    </div>
  {/if}
  {#each chart.lines as line (line)}<p>{line}</p>{/each}
  {#each chart.notes as note (note)}<p class="note">{note}</p>{/each}
</section>

<style>
  .block { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 10px 14px; border-radius: var(--sh-r-row); background: var(--sh-hover); }
  button { border: 0; font: inherit; color: inherit; cursor: pointer; background: none; }
  .periods { --seg-text: 13px; --seg-h: 30px; }
  .choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px 8px; }
  .choice { display: flex; align-items: center; gap: 6px; padding: 3px 8px; border-radius: var(--sh-r-row); font-size: 12px; text-align: left; }
  .choice[aria-pressed='true'] { background: var(--sh-raised); }
  .swatch { display: flex; flex: none; width: 10px; }
  i { flex: none; width: 10px; height: 3px; border-radius: 2px; }
  .label { flex: 1; white-space: nowrap; }
  .value { color: var(--ui-text-2); font-variant-numeric: tabular-nums; }
  .graph :global(.legend) { display: none; }
  .graph :global(.plot) { height: 200px; min-height: 200px; aspect-ratio: auto; }
  .kinds { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 14px; font-size: 12px; }
  .kind { display: inline-flex; align-items: center; gap: 5px; padding: 2px 0; }
  .kind i { background: var(--c); }
  .kind i.off { background: none; box-shadow: inset 0 0 0 1px var(--c); }
  .kind b { font-weight: 500; font-variant-numeric: tabular-nums; }
  .toggle { padding: 1px 8px; border-radius: 999px; background: var(--sh-raised); }
  p { margin: 0; font-size: 13px; text-wrap: pretty; }
  .note { color: var(--ui-text-3); font-size: 12px; }
</style>
