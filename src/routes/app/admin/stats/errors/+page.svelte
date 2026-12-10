<script lang="ts">
  import ErrorLog from '$lib/components/admin/ErrorLog.svelte';
  import ErrorsChart from '$lib/components/admin/ErrorsChart.svelte';
  import Tile from '$lib/components/admin/Tile.svelte';
  import UsageFilters from '$lib/components/admin/UsageFilters.svelte';

  let { data } = $props();

  const DATE_END = 10;
  const NO_TREND = 'new';

  const trend = (value: number | null) => (value === null ? NO_TREND : `${value > 0 ? '+' : ''}${value}%`);
  const tone = (value: number | null) => (value === null ? '' : value > 0 ? 'below' : 'above');
  const fields = $derived([
    { name: 'event', label: 'Event', value: data.filters.event, options: data.options.event },
    { name: 'class', label: 'Class', value: data.filters.errorClass, options: data.options.errorClass },
    { name: 'surface', label: 'Surface', value: data.filters.surface, options: data.options.surface },
    { name: 'os', label: 'OS', value: data.filters.os, options: data.options.os },
    { name: 'framework', label: 'Framework', value: data.filters.framework, options: data.options.framework }
  ]);
</script>

<div class="tiles">
  <Tile value={data.totals.incidents} label="Incidents" />
  <Tile value={data.totals.events} label="Error events" />
  <Tile value={data.totals.installs} label="Installs affected" />
</div>
<p class="measured">An incident is one install, one session and one class. A flood of the same error counts once and shows its event count as ×N.</p>

<h2>Errors per day</h2>
{#if data.totals.incidents === 0}
  <p class="empty">No errors in this range.</p>
{:else}
  <ErrorsChart days={data.chart.days} classes={data.chart.classes} />
{/if}

<h2>Top classes</h2>
{#if data.classes.length}
  <div class="scroll">
    <table data-testid="error-classes">
      <thead>
        <tr><th>Class</th><th>Incidents</th><th>Events</th><th>Installs</th><th>First seen</th><th>Last seen</th><th>Vs previous</th><th>Main surface</th><th>OS</th><th>Framework</th></tr>
      </thead>
      <tbody>
        {#each data.classes as row (row.errorClass)}
          <tr>
            <td>{row.errorClass}</td>
            <td>{row.incidents}</td>
            <td>{row.events}</td>
            <td>{row.installs}</td>
            <td>{row.firstAt.slice(0, DATE_END)}</td>
            <td>{row.lastAt.slice(0, DATE_END)}</td>
            <td><span class="stat-delta {tone(row.trend)}">{trend(row.trend)}</span> <span class="was">was {row.previous}</span></td>
            <td>{row.surface}</td>
            <td>{row.os}</td>
            <td>{row.framework}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <p class="empty">No errors in this range.</p>
{/if}

<h2>Log</h2>
<UsageFilters range={data.range} {fields} label="Error log filters" />
<ErrorLog log={data.log} />

<style>
  .was {
    color: var(--sx-ink-3);
    font-size: 13px;
  }
</style>
