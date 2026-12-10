<script lang="ts">
  import Failed from '$lib/components/admin/Failed.svelte';
  import Tile from '$lib/components/admin/Tile.svelte';

  let { data } = $props();

  const latest = <T,>(rows: T[] | null | undefined, key: (row: T) => string): T | undefined =>
    rows?.toSorted((a, b) => key(b).localeCompare(key(a)))[0];

  const day = $derived(latest(data.active?.day, (row) => row.period));
  const week = $derived(latest(data.active?.week, (row) => row.period));
  const signup = $derived(latest(data.signups, (row) => row.week));
  const tiles = $derived(
    [
      { label: 'Active now', value: data.insights?.activeNow.count },
      { label: 'Active, latest day', value: day?.installs },
      { label: 'Active, latest week', value: week?.installs },
      { label: 'Sign-ups, latest week', value: signup?.total },
      { label: 'Installs, ever', value: data.reach?.installs },
      { label: 'Devices, ever', value: data.reach?.devices }
    ].filter((tile) => tile.value !== undefined)
  );
</script>

{#if tiles.length}
  <div class="tiles">
    {#each tiles as tile (tile.label)}
      <Tile value={tile.value as number} label={tile.label} />
    {/each}
  </div>
{/if}

<h2>Active installs per day, last 30 days</h2>
{#if data.active}
<div class="scroll"><table>
  <thead><tr><th>Day</th><th>Active</th><th>Signed in</th><th>Anonymous</th></tr></thead>
  <tbody>
    {#each data.active.day as row (row.period)}
      <tr><td>{row.period}</td><td>{row.installs}</td><td>{row.signed_in}</td><td>{row.anonymous}</td></tr>
    {/each}
  </tbody>
</table></div>

<h2>Active installs per week</h2>
<div class="scroll"><table>
  <thead><tr><th>Week</th><th>Active</th><th>Signed in</th><th>Anonymous</th></tr></thead>
  <tbody>
    {#each data.active.week as row (row.period)}
      <tr><td>{row.period}</td><td>{row.installs}</td><td>{row.signed_in}</td><td>{row.anonymous}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}

<h2>Returning installs and edits per week</h2>
{#if data.engagement}
<div class="scroll"><table>
  <thead><tr><th>Week</th><th>Active</th><th>Returning</th><th>Returning %</th><th>Edits</th><th>Edits per active</th><th>Installs editing</th></tr></thead>
  <tbody>
    {#each data.engagement as row (row.week)}
      <tr><td>{row.week}</td><td>{row.active}</td><td>{row.returning_installs}</td><td>{row.returningShare}%</td><td>{row.edits}</td><td>{row.editsPerInstall}</td><td>{row.editors}</td></tr>
    {/each}
  </tbody>
</table></div>
<p class="note">Returning: active in an earlier week or on 2+ days. Installs with over 200 edits in a day are excluded.</p>
{:else}
<Failed />
{/if}
