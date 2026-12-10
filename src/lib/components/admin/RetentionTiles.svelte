<script lang="ts">
  import { CompareStatus, deltaText, NO_PUBLIC_BENCHMARK, statTiles } from '$lib/admin/retention-benchmarks';

  type Cohort = { week: string; installs: number; cells: { week: number; rate: number | null }[] };
  type Daily = { day: number; eligible: number; retained: number; rate: number };

  let { daily, cohorts, only, definition }: { daily: Daily[]; cohorts: Cohort[]; only?: readonly string[]; definition?: string } = $props();

  const NO_DATA = 'No data yet';

  const tiles = $derived(statTiles(daily, cohorts).filter((tile) => !only || only.includes(tile.id)));
</script>

<div class="stat-tiles" data-testid="retention-tiles">
  {#each tiles as tile (tile.id)}
    <div class="stat-tile">
      <span class="stat-name">{tile.label}</span>
      <span class="stat-value" class:unknown={tile.ours === null}>{tile.ours === null ? NO_DATA : `${tile.ours}%`}</span>
      {#each tile.comparisons as row (row.segment)}
        <div class="stat-row">
          {#if row.benchmark === null}
            <span class="stat-none">{row.segment}: {NO_PUBLIC_BENCHMARK}</span>
          {:else}
            {#if row.delta !== null}
              <span class="stat-delta {row.status}">{deltaText(row.delta)} <span class="sr">{row.status === CompareStatus.Above ? 'above' : 'below'}</span></span>
            {/if}
            <span class="stat-ref">{row.delta === null ? '' : 'vs '}{row.segment} median {row.benchmark}%</span>
            <span class="stat-def">{row.definition}</span>
          {/if}
        </div>
      {/each}
    </div>
  {/each}
</div>
{#if definition}
  <p class="note" data-testid="tiles-definition">Ours: {definition}</p>
{/if}
