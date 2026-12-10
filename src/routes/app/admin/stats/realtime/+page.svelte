<script lang="ts">
  import BarsLine from '$lib/components/admin/BarsLine.svelte';
  import Failed from '$lib/components/admin/Failed.svelte';
  import Tile from '$lib/components/admin/Tile.svelte';

  let { data } = $props();

  const MINUTES = 30;
  const minuteLabel = (index: number) => `-${MINUTES - 1 - index}m`;
</script>

{#if data.insights}
  <div class="tiles">
    <Tile value={data.insights.activeNow.count} label="Active now" />
  </div>

  <h2>Installs seen per minute, last 30 minutes</h2>
  <BarsLine points={data.insights.activeNow.series.map((value, index) => ({ day: minuteLabel(index), value }))} label="Installs seen per minute" valueName="Installs per minute" unit="minute" />
  <p class="note">Active now: installs with an event in the last 5 minutes. Reload the page to refresh.</p>
{:else}
  <Failed text="Couldn't load these charts." />
{/if}
