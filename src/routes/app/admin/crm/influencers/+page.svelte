<script lang="ts">
  import { enhance } from '$app/forms';
  import { page } from '$app/stores';
  import { CRM_HOME } from '$lib/admin/pages';
  import { COST_STATUSES, PLATFORMS } from '$lib/crm/influencers';
  import InfluencerTable from '../InfluencerTable.svelte';
  import Unavailable from '../Unavailable.svelte';

  let { data, form } = $props();

  const LIST = `${CRM_HOME}/influencers`;
  const params = $derived($page.url.searchParams);
</script>

{#if data.unavailable}
  <Unavailable />
{:else}
  <p class="budget" class:over={data.board.budget.over} data-testid="crm-budget">
    <strong>€{data.board.budget.spent}</strong> booked of €{data.board.budget.limit}
    <span class="sub">{data.board.budget.over ? `€${-data.board.budget.left} over` : `€${data.board.budget.left} left`}</span>
    <a href="{LIST}/simulate" class="simulate-link">Simulate a budget</a>
  </p>

  <details class="add" data-testid="crm-influencer-import" open={Boolean(form?.error)}>
    <summary>Import influencers</summary>
    <form method="post" action="?/import" enctype="multipart/form-data" class="import-form" use:enhance>
      <label class="filter wide"><span class="filter-label">JSON array</span><textarea name="json" rows="6" placeholder={'[{"name": "…", "platform": "podcast", "cost_eur": 100, "cost_status": "public", "fit_score": 4}]'}></textarea></label>
      <label class="filter"><span class="filter-label">Or a JSON file</span><input type="file" name="file" accept=".json,application/json" /></label>
      <button type="submit" class="primary">Import</button>
    </form>
    <p class="note">Fields: name, platform (youtube, newsletter, podcast, x, linkedin, tiktok, instagram, marketplace), url, audience, topic, cost_eur, avg_views, reach, avg_comments, engagement_rate, metrics_source_url, metrics_note, cost_note, cost_status, cost_source_url, contact_email, contact_url, country, fit_score, why, notes, stage. Rows without a name or a known platform are skipped, and so are rows whose url (or name on that platform) is already in the list.</p>
  </details>
  {#if form?.error}
    <p class="note error" role="alert">{form.error}</p>
  {:else if form?.added !== undefined}
    <p class="note" role="status" data-testid="crm-influencer-import-result">Added {form.added}. Duplicates {form.duplicates}. Skipped {form.skipped}.</p>
  {/if}

  <form method="get" class="filters crm-filters influencer-filters" data-sveltekit-keepfocus data-testid="crm-influencer-filters">
    <label class="filter">
      <span class="filter-label">Platform</span>
      <select name="platform">
        <option value="">All</option>
        {#each PLATFORMS as entry (entry.id)}<option value={entry.id} selected={params.get('platform') === entry.id}>{entry.label}</option>{/each}
      </select>
    </label>
    <label class="filter">
      <span class="filter-label">Cost</span>
      <select name="cost_status">
        <option value="">All</option>
        {#each COST_STATUSES as entry (entry.id)}<option value={entry.id} selected={params.get('cost_status') === entry.id}>{entry.label}</option>{/each}
      </select>
    </label>
    <div class="filter actions"><button type="submit" class="primary">Filter</button><a href={LIST}>Clear</a></div>
  </form>

  <InfluencerTable influencers={data.board.influencers} href={(id) => `${LIST}/${id}`} />
{/if}
