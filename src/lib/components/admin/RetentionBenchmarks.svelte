<script lang="ts">
  import { dailyRows, MONTH_ONE_DAY, noFitYet, shapeOf, SHAPE_GRADE, SHAPE_RULE, SIX_MONTH_REFERENCES, SOURCES, targetRows } from '$lib/admin/retention-benchmarks';

  type Cohort = { week: string; installs: number; cells: { week: number; rate: number | null }[] };
  type Daily = { day: number; eligible: number; retained: number; rate: number };

  let { daily, cohorts }: { daily: Daily[]; cohorts: Cohort[] } = $props();

  const NO_DATA = 'No data yet';

  const targets = $derived(targetRows(cohorts));
  const shape = $derived(shapeOf(cohorts));
  const monthOne = $derived(daily.find((point) => point.day === MONTH_ONE_DAY && point.eligible > 0)?.rate ?? null);
  const unfit = $derived(noFitYet(monthOne, shape));
</script>

<div class="bench">
  <div>
    <h3>Our numbers vs Feega targets</h3>
    <div class="scroll"><table>
      <thead><tr><th>Weekly retention</th><th>Ours</th><th>Good</th><th>Great</th><th>Status</th></tr></thead>
      <tbody>
        {#each targets as row (row.id)}
          <tr>
            <td>{row.label}</td>
            <td>{row.ours === null ? NO_DATA : `${row.ours}%`}</td>
            <td>{row.good}</td>
            <td>{row.great}</td>
            <td>{#if row.grade}<span class="grade {row.grade}">{row.grade}</span>{:else}-{/if}</td>
          </tr>
        {/each}
        <tr>
          <td>Curve shape</td>
          <td>{shape ?? NO_DATA}</td>
          <td>{SHAPE_RULE}</td>
          <td>-</td>
          <td>{#if shape}<span class="grade {SHAPE_GRADE[shape]}">{SHAPE_GRADE[shape]}</span>{:else}-{/if}</td>
        </tr>
      </tbody>
    </table></div>
    <p class="note">Averaged over the cohorts old enough for each week, weighted by installs. The Feega bands are our own estimate, derived from the sources below.</p>
  </div>

  {#if unfit}
    <p class="verdict">No product-market fit yet: day 30 is under 12% and the curve is still falling.</p>
  {/if}

  <div>
    <h3>Our daily numbers vs published benchmarks</h3>
    <div class="scroll"><table>
      <thead><tr><th>Metric</th><th>Source</th><th>Ours</th><th>Benchmark</th></tr></thead>
      <tbody>
        {#each dailyRows(daily) as row (row.source + row.label)}
          <tr><td>{row.label}</td><td>{row.source}</td><td>{row.ours}</td><td>{row.reference}</td></tr>
        {/each}
      </tbody>
    </table></div>
    <p class="note">Amplitude covers 2,500+ companies and counts the exact day of the return. The SaaS composite is directional.</p>
  </div>

  <div>
    <h3>Six-month retention, the reference for paying Cloud customers</h3>
    <div class="scroll"><table>
      <thead><tr><th>Segment</th><th>Good</th><th>Great</th></tr></thead>
      <tbody>
        {#each SIX_MONTH_REFERENCES as row (row.label)}
          <tr><td>{row.label}</td><td>{row.good}</td><td>{row.great}</td></tr>
        {/each}
      </tbody>
    </table></div>
    <p class="note">From Lenny Rachitsky. We have no six-month history yet, so there is no number of ours to compare.</p>
  </div>

  <div>
    <p class="note">Feega is used when you work on UI, not every day, so weekly retention is the main signal. Daily numbers look low by nature.</p>
    <p class="note">We count installs, not people, and a day N return means exactly day N, the strictest definition.</p>
    <ul>
      {#each SOURCES as source (source.href)}
        <li><a href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a></li>
      {/each}
    </ul>
  </div>
</div>
