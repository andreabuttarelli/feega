<script lang="ts">
  import { enhance } from '$app/forms';
  import { page } from '$app/stores';
  import { CRM_HOME } from '$lib/admin/pages';
  import { STAGES } from '$lib/crm/stages';
  import ContactTable from '../ContactTable.svelte';
  import Unavailable from '../Unavailable.svelte';

  let { data, form } = $props();

  const SCORES = [1, 2, 3, 4, 5];
  const LIST = `${CRM_HOME}/contacts`;
  const params = $derived($page.url.searchParams);
</script>

{#if data.unavailable}
  <Unavailable />
{:else}
  <details class="add" data-testid="crm-add" open={Boolean(form?.error)}>
    <summary>Add contact</summary>
    <form method="post" action="?/create" class="fields" use:enhance>
      <label><span>Name</span><input name="name" required /></label>
      <label><span>Company</span><input name="company" /></label>
      <label><span>Role</span><input name="role" /></label>
      <label><span>Email</span><input name="email" type="email" /></label>
      <label><span>Website</span><input name="website" /></label>
      <label><span>Source URL</span><input name="source_url" /></label>
      <label><span>Country</span><input name="country" /></label>
      <label><span>Tags</span><input name="tags" placeholder="agency, it" /></label>
      <button type="submit" class="save">Add</button>
    </form>
    {#if form?.error}<p class="note error" role="alert">{form.error}</p>{/if}
  </details>

  <form method="get" class="filters crm-filters" data-sveltekit-keepfocus data-testid="crm-filters">
    <label class="filter"><span class="filter-label">Search</span><input type="search" name="q" value={params.get('q') ?? ''} placeholder="Name, company, tag" /></label>
    <label class="filter">
      <span class="filter-label">Stage</span>
      <select name="stage">
        <option value="">All</option>
        {#each STAGES as entry (entry.id)}<option value={entry.id} selected={params.get('stage') === entry.id}>{entry.label}</option>{/each}
      </select>
    </label>
    <label class="filter">
      <span class="filter-label">Tag</span>
      <select name="tag">
        <option value="">All</option>
        {#each data.board.tags as tag (tag)}<option value={tag} selected={params.get('tag') === tag}>{tag}</option>{/each}
      </select>
    </label>
    <label class="filter">
      <span class="filter-label">Score</span>
      <select name="score">
        <option value="">Any</option>
        {#each SCORES as score (score)}<option value={score} selected={params.get('score') === String(score)}>{score}+</option>{/each}
      </select>
    </label>
    <div class="filter actions"><button type="submit" class="primary">Filter</button><a href={LIST}>Clear</a></div>
  </form>

  <ContactTable contacts={data.board.contacts} today={data.board.today} href={(id) => `${LIST}/${id}`} />
{/if}
