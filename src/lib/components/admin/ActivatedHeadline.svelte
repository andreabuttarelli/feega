<script lang="ts">
  import CohortTable from './CohortTable.svelte';
  import { ACTIVATED_DEFINITION } from '$lib/admin/retention-activated';
  import { cohortAverage, targetRows } from '$lib/admin/retention-benchmarks';

  type Cohort = { week: string; installs: number; cells: { week: number; rate: number | null }[] };
  type Activated = { weeks: number[]; cohorts: Cohort[]; internal: boolean };

  let { activated }: { activated: Activated | null } = $props();

  const NO_DATA = 'No data yet';
  const NO_DEVICES = 'No device has made a first edit with a device id yet. Device ids reach events from 5 December 2026, so this fills up as people update.';
  const UNAVAILABLE = 'Activated retention needs the database update that is not applied yet.';
  const INTERNAL_MISSING = 'Internal devices are not left out yet: the database update is not applied.';

  const counted = $derived(activated ? activated.cohorts.reduce((sum, cohort) => sum + cohort.installs, 0) : 0);
  const averages = $derived(activated ? activated.weeks.map((week) => ({ week, rate: cohortAverage(activated.cohorts, week) })) : []);
  const grades = $derived(activated ? targetRows(activated.cohorts) : []);
  const gradeOf = (week: number) => grades.find((row) => row.id === `w${week}`);
</script>

<section class="headline" data-testid="activated">
  <span class="badge">Headline metric</span>
  <h2>Activated retention</h2>
  <p class="note">{ACTIVATED_DEFINITION}</p>

  {#if activated}
    {#if !activated.internal}
      <p class="note unavailable" data-testid="activated-internal-missing">{INTERNAL_MISSING}</p>
    {/if}

    {#if counted === 0}
      <p class="note" data-testid="activated-empty">{NO_DEVICES}</p>
    {/if}

    <div class="week-strip" data-testid="activated-weeks">
      {#each averages as item (item.week)}
        {@const target = gradeOf(item.week)}
        <div class="stat-tile">
          <span class="stat-name">W{item.week}</span>
          <span class="stat-value" class:unknown={item.rate === null}>{item.rate === null ? NO_DATA : `${item.rate}%`}</span>
          {#if target}
            <span class="stat-ref">Good {target.good}, great {target.great}</span>
            {#if target.grade}<span class="grade {target.grade}">{target.grade}</span>{/if}
          {/if}
        </div>
      {/each}
    </div>

    <h3>Weekly cohorts, by first edit</h3>
    <CohortTable rows={activated.cohorts} unit="Devices" />
    <p class="note">Share of the cohort active with an edit in the Nth week after its first week. A week shows once it is over. Weeks 8 and 12 show when the range is long enough.</p>
  {:else}
    <p class="note unavailable" data-testid="activated-unavailable">{UNAVAILABLE}</p>
  {/if}
</section>
