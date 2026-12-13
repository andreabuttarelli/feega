<script lang="ts">
  import { CRM_HOME } from '$lib/admin/pages';
  import { MAX_BUDGET_EUR, Pin } from '$lib/crm/influencer-simulate';
  import { ASSUMPTIONS, REFERENCE_COST_PER_1K_EUR, SCORE_WEIGHTS, SPREAD, TARGET_ENGAGEMENT_PERCENT } from '$lib/crm/influencer-value';
  import { PLATFORMS, platformLabel } from '$lib/crm/influencers';
  import Unavailable from '../../Unavailable.svelte';

  let { data } = $props();

  const LIST = `${CRM_HOME}/influencers`;
  const percent = (rate: number) => `${+(rate * 100).toFixed(1)}%`;
  const whole = (value: number) => Math.round(value).toLocaleString('en');
  const range = (value: { low: number; mid: number; high: number }) => `${value.mid.toFixed(1)} (${value.low.toFixed(1)} to ${value.high.toFixed(1)})`;
  const submitOnChange = (event: Event) => (event.currentTarget as HTMLFormElement).requestSubmit();
</script>

{#if data.unavailable}
  <Unavailable />
{:else}
  <a class="back-link" href={LIST}>All influencers</a>

  <form method="get" class="simulator" data-sveltekit-keepfocus onchange={submitOnChange} data-testid="crm-simulator">
    <div class="simulator-controls">
      <label class="filter"><span class="filter-label">Budget (€)</span><input type="number" name="budget" min="0" max={MAX_BUDGET_EUR} step="1" value={data.options.budget} /></label>
      <label class="check"><input type="checkbox" name="estimated" checked={data.options.includeEstimated} /> Include estimated prices</label>
      <noscript><button type="submit" class="primary">Simulate</button></noscript>
    </div>

    <p class="budget" data-testid="crm-simulation-totals">
      <strong>€{data.result.totals.cost}</strong> of €{data.options.budget}
      <span class="sub">{data.result.left < 0 ? `€${-data.result.left} over` : `€${data.result.left} left`}</span>
      · reach {whole(data.result.totals.reach)} · clicks {whole(data.result.totals.clicks)} · signups {range(data.result.totals.signups)}
    </p>

    <div class="scroll">
      <table data-testid="crm-simulation">
        <thead><tr><th>Creator</th><th>Platform</th><th>Cost</th><th>Reach</th><th>Signups</th><th>Picked</th><th>Pin in</th><th>Pin out</th></tr></thead>
        <tbody>
          {#each data.result.candidates as row (row.id)}
            <tr>
              <td><a class="contact" href="{LIST}/{row.id}"><span class="who">{row.name}</span></a></td>
              <td>{platformLabel(row.platform)}</td>
              <td>€{row.costEur}</td>
              <td>{whole(row.reach)}</td>
              <td>{range(row.signups)}</td>
              <td>{data.result.chosen.some((picked) => picked.id === row.id) ? 'Yes' : '—'}</td>
              <td><input type="checkbox" name="in" value={row.id} checked={row.pinned === Pin.In} aria-label="Pin {row.name} in" /></td>
              <td><input type="checkbox" name="out" value={row.id} checked={row.pinned === Pin.Out} aria-label="Pin {row.name} out" /></td>
            </tr>
          {:else}
            <tr><td colspan="8" class="empty-row">No influencer has a known cost yet.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  </form>

  <section class="assumptions" data-testid="crm-assumptions">
    <h3>Assumptions</h3>
    <p class="note">
      Reach is the reach field, else average views, else audience × view rate. Clicks = reach × click rate. Signups = clicks × signup rate, shown as a range of ×{SPREAD.low} to ×{SPREAD.high}. Only placements with a known cost count: public
      prices, plus estimated ones when the toggle is on. Declined creators are left out. The best set is the one with the most expected signups inside the budget.
    </p>
    <div class="scroll">
      <table>
        <thead><tr><th>Platform</th><th>View rate</th><th>Click rate</th><th>Visit to signup</th></tr></thead>
        <tbody>
          {#each PLATFORMS as entry (entry.id)}
            <tr><td>{entry.label}</td><td>{percent(ASSUMPTIONS[entry.id].viewRate)}</td><td>{percent(ASSUMPTIONS[entry.id].ctr)}</td><td>{percent(ASSUMPTIONS[entry.id].signupRate)}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="note">
      Value score, 0 to 100: cost per 1k reach (weight {SCORE_WEIGHTS.cost}, 50 at €{REFERENCE_COST_PER_1K_EUR} per 1k), engagement (weight {SCORE_WEIGHTS.engagement}, full at {TARGET_ENGAGEMENT_PERCENT}%) and fit (weight {SCORE_WEIGHTS.fit}). A missing
      engagement or fit is left out and the weights are rescaled.
    </p>
  </section>
{/if}
