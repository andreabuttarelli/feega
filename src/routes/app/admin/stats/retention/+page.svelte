<script lang="ts">
  import Failed from '$lib/components/admin/Failed.svelte';
  import CohortTable from '$lib/components/admin/CohortTable.svelte';
  import RetentionBenchmarks from '$lib/components/admin/RetentionBenchmarks.svelte';
  import RetentionCurve from '$lib/components/admin/RetentionCurve.svelte';
  import RetentionFilters from '$lib/components/admin/RetentionFilters.svelte';
  import RetentionTiles from '$lib/components/admin/RetentionTiles.svelte';
  import StickinessTable from '$lib/components/admin/StickinessTable.svelte';
  import ActivatedHeadline from '$lib/components/admin/ActivatedHeadline.svelte';
  import { summary } from '$lib/admin/retention-filters';

  let { data } = $props();
</script>

{#if data.insights}
  <ActivatedHeadline activated={data.insights.activated} />
{/if}

<h2>Stickiness</h2>
{#if data.insights?.stickiness}
  <StickinessTable rows={data.insights.stickiness} />
{:else}
  <p class="note unavailable">Stickiness needs the admin_stickiness database function.</p>
{/if}

<h2>All installs, any activity</h2>
{#if data.insights?.retention}
  <RetentionFilters range={data.range} filters={data.insights.retention.requested} extended={data.insights.retention.extended} internal={data.internal?.scope} />
  <p class="measured" data-testid="measured-on">Measured on: {summary(data.insights.retention.applied)}.</p>
  {#if data.internal?.scope === 'exclude' && !data.insights.retention.internal}
    <p class="note unavailable">Internal devices are not left out yet: the database update is not applied.</p>
  {/if}
{/if}

<h2>Daily retention</h2>
{#if data.insights}
  <RetentionCurve rows={data.insights.dailyRetention} />
  <RetentionTiles daily={data.insights.dailyRetention} cohorts={data.insights.weeklyCohorts} />
  <p class="note">Cohort members seen again exactly N days after their cohort day. Those too young for day N are left out.</p>

  <h2>Weekly cohorts</h2>
  <CohortTable rows={data.insights.weeklyCohorts} />
  <p class="note">Share of the cohort active in the Nth week after its first week. A week shows once it is over.</p>

  <h2>Benchmarks</h2>
  {#if data.insights.retention}
    <p class="note">Graded on: {summary(data.insights.retention.applied)}.</p>
  {/if}
  <RetentionBenchmarks daily={data.insights.dailyRetention} cohorts={data.insights.weeklyCohorts} />
{:else}
  <Failed text="Couldn't load these charts." />
{/if}

<h2>Funnel, installs first seen in the last 30 days</h2>
{#if data.funnel}
<div class="scroll"><table>
  <thead><tr><th>Step</th><th>Installs</th><th>Of first seen</th></tr></thead>
  <tbody>
    {#each data.funnel as row (row.step)}
      <tr><td>{row.step}</td><td>{row.installs}</td><td>{row.percent}%</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}

<h2>Retention by weekly cohort</h2>
{#if data.retention}
<div class="scroll"><table>
  <thead><tr><th>Cohort</th><th>Installs</th><th>+1</th><th>+2</th><th>+4</th><th>+8</th></tr></thead>
  <tbody>
    {#each data.retention as row (row.cohort)}
      <tr><td>{row.cohort}</td><td>{row.installs}</td><td>{row.w1}%</td><td>{row.w2}%</td><td>{row.w4}%</td><td>{row.w8}%</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}
