<script lang="ts">
  import { enhance } from '$app/forms';
  import { costPer1k, valueScore } from '$lib/crm/influencer-value';
  import { costLabel } from '$lib/crm/influencer-board';
  import { COST_STATUSES, INFLUENCER_STAGES, platformLabel, type Influencer } from '$lib/crm/influencers';
  import ScoreDots from './ScoreDots.svelte';

  let { influencers, href }: { influencers: Influencer[]; href: (id: string) => string } = $props();

  const UNKNOWN_COST = '?';
  const keepValues = () => async ({ update }: { update: (options: { reset: boolean }) => Promise<void> }) => update({ reset: false });
  const submitOnChange = (event: Event) => (event.currentTarget as HTMLFormElement).requestSubmit();
</script>

<div class="scroll">
  <table data-testid="crm-influencers">
    <thead><tr><th>Creator</th><th>Score</th><th>Fit</th><th>Cost</th><th>€ / 1k reach</th><th>Platform</th><th class="audience">Audience</th><th>Stage</th><th>Contact</th></tr></thead>
    <tbody>
      {#each influencers as row (row.id)}
        <tr>
          <td class="creator">
            <a class="contact" href={href(row.id)}>
              <span class="who">{row.name}</span>
              {#if row.topic}<span class="sub">{row.topic}</span>{/if}
            </a>
          </td>
          <td data-testid="crm-value-score">{valueScore(row)?.toFixed(0) ?? '?'}</td>
          <td><ScoreDots score={row.fitScore} /></td>
          <td>
            {#key `${row.id}:${row.updatedAt}`}
              <form method="post" action="?/cost" class="cost-form" use:enhance={keepValues} onchange={submitOnChange}>
                <input type="hidden" name="id" value={row.id} />
                {#if costLabel(row) === UNKNOWN_COST}<span class="cost" data-testid="crm-cost">{UNKNOWN_COST}</span>{/if}
                <input type="number" name="cost_eur" min="0" step="any" value={row.costEur ?? ''} placeholder="€" aria-label="Cost in euro" title={costLabel(row)} />
                <select name="cost_status" aria-label="Cost status">
                  {#each COST_STATUSES as entry (entry.id)}<option value={entry.id} selected={row.costStatus === entry.id}>{entry.label}</option>{/each}
                </select>
              </form>
            {/key}
          </td>
          <td data-testid="crm-cost-per-1k">{costPer1k(row)?.toFixed(1) ?? '?'}</td>
          <td>{platformLabel(row.platform)}</td>
          <td class="audience">{row.audience ?? '—'}</td>
          <td>
            {#key `${row.id}:${row.updatedAt}`}
              <form method="post" action="?/stage" use:enhance={keepValues} onchange={submitOnChange}>
                <input type="hidden" name="id" value={row.id} />
                <select name="stage" class="stage" data-stage={row.stage} aria-label="Stage">
                  {#each INFLUENCER_STAGES as entry (entry.id)}<option value={entry.id} selected={row.stage === entry.id}>{entry.label}</option>{/each}
                </select>
              </form>
            {/key}
          </td>
          <td class="reach">
            {#if row.contactEmail}
              <a href="mailto:{row.contactEmail}" title={row.contactEmail}>{row.contactEmail}</a>
            {:else if row.contactUrl}
              <a href={row.contactUrl} target="_blank" rel="noreferrer">Contact page</a>
            {:else}
              <span class="sub">—</span>
            {/if}
          </td>
        </tr>
      {:else}
        <tr><td colspan="9" class="empty-row">No influencers match.</td></tr>
      {/each}
    </tbody>
  </table>
</div>
