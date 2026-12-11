<script lang="ts">
  import BarsLine from '$lib/components/admin/BarsLine.svelte';
  import CountryBars from '$lib/components/admin/CountryBars.svelte';
  import RankedTable from '$lib/components/admin/RankedTable.svelte';
  import TrafficHeader from '$lib/components/admin/TrafficHeader.svelte';
  import Tile from '$lib/components/admin/Tile.svelte';

  let { data } = $props();

  const NOT_ENABLED = 'Analytics not enabled for this project';
  const READ_FAILED = "Couldn't read Vercel Analytics.";

  const signed = (change: number | null) => (change === null ? '-' : `${change > 0 ? '+' : ''}${change}%`);
</script>

{#await data.traffic}
  <p class="empty">Reading Vercel...</p>
{:then traffic}
{#if traffic?.status === 'ok'}
  {@const name = traffic.metric === 'visitors' ? 'Visitors' : 'Pageviews'}
  {@const series = traffic.series}

  {#if traffic.header}
    <TrafficHeader header={traffic.header} />
  {/if}

  <nav class="chips" aria-label="Sites">
    {#each traffic.sites as site (site.id)}
      <a href={site.href} aria-current={site.selected ? 'true' : undefined}>{site.label}</a>
    {/each}
  </nav>

  <nav class="chips" aria-label="Metric">
    {#each traffic.metrics as metric (metric.id)}
      <a href={metric.href} aria-current={metric.active ? 'true' : undefined}>{metric.label}</a>
    {/each}
  </nav>

  {#each traffic.notices as notice (notice.label)}
    <p class="note">{notice.label}: {notice.state === 'disabled' ? NOT_ENABLED : READ_FAILED}</p>
  {/each}

  {#if series}
    <div class="tiles">
      <Tile value={series.last} label="{name}, last full week" />
      <Tile value={signed(series.change)} label="Week over week" />
      <Tile value={series.average} label="Avg {name.toLowerCase()} per week" />
      <Tile value={signed(series.avgGrowth)} label="Avg weekly growth" />
    </div>

    <BarsLine
      points={series.points.map((point) => ({ day: point.day, value: point.value, total: point.total, partial: point.partial, note: point.growth === null ? undefined : signed(point.growth) }))}
      label="{name} per week"
      unit="week"
      valueName="{name} per week"
      totalName="Cumulative"
      noteName="Week over week"
    />

    <h3>Week over week</h3>
    <div class="scroll"><table>
      <thead><tr><th>Week</th><th>{name}</th><th>Growth</th></tr></thead>
      <tbody>
        {#each series.points as point (point.day)}
          <tr class={point.partial ? 'muted' : undefined}><td>{point.day.slice(5)}</td><td>{point.value}</td><td>{point.partial ? 'partial' : signed(point.growth)}</td></tr>
        {/each}
      </tbody>
    </table></div>
    <p class="note">Avg weekly growth is the compounded weekly rate, from the first week with traffic to the last full week. The average per week covers the same weeks. The week in progress is greyed out and left out.</p>

    <RankedTable title="Top pages" head="Page" rows={traffic.pages} />
    <RankedTable title="Top referrers" head="Referrer" rows={traffic.referrers} />
    <h3>Top countries</h3>
    {#if traffic.countries?.length}
      <CountryBars rows={traffic.countries} />
    {:else}
      <p class="empty">No traffic in this range.</p>
    {/if}
    <RankedTable title="Devices" head="Device" rows={traffic.devices} />
    <p class="note">Top ten of each list for the selected range, summed over the selected sites.</p>
  {/if}
{:else if traffic?.status === 'no-token'}
  <p class="empty">Traffic needs a Vercel access token. Set {traffic.envVar} on the server and reload.</p>
{:else}
  <p class="empty">{READ_FAILED}</p>
{/if}
{/await}
