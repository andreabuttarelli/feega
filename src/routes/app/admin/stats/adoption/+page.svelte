<script lang="ts">
  import BarsLine from '$lib/components/admin/BarsLine.svelte';

  let { data } = $props();

  const TITLES: Record<string, string> = {
    relayShares: 'Shared a relay link',
    collaborations: 'Collaborated in real time',
    cloudProjects: 'Opened a Cloud project',
    firstEdits: 'Made a first edit',
    signIns: 'Signed in',
    githubConnections: 'Connected GitHub'
  };

  const SOURCES: Record<string, string> = {
    relayShares: 'Distinct people who started a relay share, by the day of their first one.',
    collaborations: 'Relay sessions a guest joined, by the day of the first join.',
    cloudProjects: 'Teams that created a Cloud project, by the day of their first.',
    firstEdits: 'Installs with a first edit event.',
    signIns: 'Installs with a sign in event.',
    githubConnections: 'People who connected GitHub.'
  };
</script>

{#each data.adoption as item (item.metric)}
  <h2>{TITLES[item.metric]}</h2>
  {#if item.series}
    <BarsLine points={item.series.map((point) => ({ day: point.day, value: point.count, total: point.total }))} label="{TITLES[item.metric]} per day and cumulative" />
    <p class="note">{item.inRange} in this range, {item.ever} ever. {SOURCES[item.metric]}</p>
  {:else}
    <p class="empty">Couldn't load this metric.</p>
  {/if}
{/each}

<h2>Not tracked yet</h2>
<ul class="untracked">
  {#each data.notTracked ?? [] as item (item.label)}
    <li class="empty"><strong>{item.label}</strong><br />Add event: {item.event}</li>
  {/each}
</ul>

<style>
  .untracked {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
