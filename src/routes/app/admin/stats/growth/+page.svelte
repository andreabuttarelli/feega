<script lang="ts">
  import Failed from '$lib/components/admin/Failed.svelte';
  import BarsLine from '$lib/components/admin/BarsLine.svelte';

  let { data } = $props();

  const TITLES: Record<string, string> = { installs: 'Installs', devices: 'Devices', users: 'Users', teams: 'Teams' };
</script>

{#each data.growth as item (item.metric)}
  <h2>{TITLES[item.metric]}</h2>
  {#if item.series}
    <BarsLine points={item.series.map((point) => ({ day: point.day, value: point.count, total: point.total }))} label="{TITLES[item.metric]} per day and cumulative" />
    <p class="note">{item.inRange} in this range, {item.ever} ever.</p>
  {:else}
    <p class="empty">Couldn't load this metric.</p>
  {/if}
{/each}

<h2>Sign-ups per week</h2>
{#if data.signups}
<div class="scroll"><table>
  <thead><tr><th>Week</th><th>Real</th><th>Confirmed</th><th>Blocked domains</th></tr></thead>
  <tbody>
    {#each data.signups as row (row.week)}
      <tr><td>{row.week}</td><td>{row.total}</td><td>{row.confirmed}</td><td>{row.blocked ?? '-'}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}
