<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import Search from '@lucide/svelte/icons/search';
  import type { CollectionView, Entry } from '@feega/md-collections/types';
  import EntryEditor from './EntryEditor.svelte';
  import type { CollectionsPort } from './port';
  import { ORDER_LABEL, Order, entriesIn, firstLocale, shown } from './model';

  type Props = { port: CollectionsPort; collection: CollectionView; previewBase: string | null };

  let { port, collection, previewBase }: Props = $props();

  let query = $state('');
  let order = $state<Order>(Order.Newest);
  let opened = $state<string | null>(null);
  let making = $state(false);
  let title = $state('');
  let problem = $state('');
  let picked = $state<string | null>(null);

  const locale = $derived(collection.locales.some((one) => one.code === picked) ? picked : firstLocale(collection));
  const inLocale = $derived(entriesIn(collection, collection.entries, locale));
  const list = $derived(shown(inLocale, query, order));
  const entry = $derived(collection.entries.find((one) => one.path === opened) ?? null);
  const drafts = $derived(inLocale.filter((one) => one.draft === true).length);

  async function make() {
    const name = title.trim();
    if (!name) {
      return;
    }
    const made = await port.create(collection.id, name, locale ?? undefined);
    if (!made.ok) {
      problem = made.error;
      return;
    }
    problem = '';
    making = false;
    title = '';
    port.refresh();
    opened = made.path;
  }

  const stamp = (one: Entry) => (one.date ? one.date.slice(0, 10) : '');
</script>

{#if opened}
  {#key opened}
    <EntryEditor {port} {collection} entry={entry ?? { path: opened, slug: opened.split('/').pop()!.replace(/\.\w+$/, ''), title: opened, date: '', draft: null, locale: null }} {previewBase} onclose={() => ((opened = null), port.refresh())} ondeleted={() => ((opened = null), port.refresh())} />
  {/key}
{:else}
  <section class="collection" data-testid="collection-view" data-collection={collection.id}>
    <header>
      <h2>{collection.name}</h2>
      <span class="count" data-testid="entry-count">{inLocale.length} {inLocale.length === 1 ? 'entry' : 'entries'}{drafts ? ` · ${drafts} draft${drafts === 1 ? '' : 's'}` : ''}</span>
      {#if collection.locales.length > 1}
        <span class="locales" role="group" aria-label="Language" data-testid="entry-locales">
          {#each collection.locales as one (one.code)}
            <button type="button" class:on={locale === one.code} data-testid="entry-locale" data-locale={one.code} onclick={() => (picked = one.code)}>{one.code}</button>
          {/each}
        </span>
      {/if}
      <span class="spacer"></span>
      <button type="button" class="new" data-testid="new-entry" onclick={() => (making = !making)}><Plus size={13} />New post</button>
    </header>

    {#if making}
      <form class="make" data-testid="new-entry-form" onsubmit={(e) => (e.preventDefault(), void make())}>
        <!-- svelte-ignore a11y_autofocus -->
        <input placeholder="Title of the new post" bind:value={title} autofocus data-testid="new-entry-title" />
        <button type="submit" class="go" disabled={!title.trim()} data-testid="new-entry-create">Create</button>
        <button type="button" onclick={() => (making = false)}>Cancel</button>
      </form>
    {/if}
    {#if problem}<p class="problem" data-testid="entry-problem">{problem}</p>{/if}

    <div class="bar">
      <label class="search"><Search size={13} /><input type="search" placeholder="Search" bind:value={query} data-testid="entry-search" /></label>
      <select bind:value={order} aria-label="Sort" data-testid="entry-sort">
        {#each Object.values(Order) as one (one)}<option value={one}>{ORDER_LABEL[one]}</option>{/each}
      </select>
    </div>

    <ul class="entries" data-testid="entry-list">
      {#each list as one (one.path)}
        <li>
          <button type="button" data-testid="entry-row" data-slug={one.slug} onclick={() => (opened = one.path)}>
            <span class="title">{one.title}</span>
            <span class="slug">{one.slug}</span>
            {#if one.draft}<span class="badge" data-testid="draft-badge">Draft</span>{/if}
            <span class="date">{stamp(one)}</span>
          </button>
        </li>
      {:else}
        <li class="none">{inLocale.length ? `Nothing matches "${query}"` : 'No entries yet. Create the first post.'}</li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .collection {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    overflow: auto;
    color: var(--ui-text);
    font-size: var(--ui-text-md);
  }

  header {
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding: 20px 24px 8px;
  }

  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
    text-transform: capitalize;
  }

  .count {
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }

  .spacer {
    flex: 1;
  }

  .locales {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .locales button {
    height: 22px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-transform: uppercase;
    cursor: pointer;
  }

  .locales button.on {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .new,
  .go,
  .make button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .new,
  .go {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .go:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .make {
    display: flex;
    gap: 8px;
    padding: 4px 24px 8px;
  }

  .make input {
    flex: 1;
    height: 28px;
    padding: 0 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .make input:focus {
    outline: 0;
    border-color: var(--ui-accent);
  }

  .bar {
    display: flex;
    gap: 8px;
    padding: 8px 24px;
  }

  .search {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 10px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-3);
  }

  .search input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
  }

  select {
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .entries {
    margin: 0;
    padding: 4px 16px 40px;
    list-style: none;
  }

  .entries button {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 180px) auto 84px;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 9px 8px;
    border: 0;
    border-bottom: 1px solid var(--ui-divider);
    border-radius: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .entries button:hover {
    background: var(--ui-input);
  }

  .title,
  .slug {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .slug,
  .date {
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }

  .date {
    text-align: right;
  }

  .badge {
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-orange) 20%, transparent);
    color: var(--ui-orange);
    font-size: var(--ui-text-xs);
  }

  .none {
    padding: 24px 8px;
    color: var(--ui-text-3);
  }

  .problem {
    margin: 0 24px;
    padding: 8px 12px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }
</style>
