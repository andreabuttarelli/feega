<script lang="ts">
  import CountryBars from '$lib/components/admin/CountryBars.svelte';
  import Failed from '$lib/components/admin/Failed.svelte';

  let { data } = $props();
</script>

<h2>Where installs are</h2>
{#if data.insights}
  <CountryBars rows={data.insights.countries} />
  <p class="note">Distinct installs seen in the range, by the country of their latest event.</p>
{:else}
  <Failed text="Couldn't load these charts." />
{/if}
