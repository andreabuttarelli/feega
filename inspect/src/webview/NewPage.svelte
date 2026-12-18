<script lang="ts">
  import { pending } from './pending';
  import type { LibraryEntry } from '../messages';

  type Props = { items: LibraryEntry[]; oncreate: (route: string, item: string | null) => unknown; ondone: () => void };

  const SECTION = 'section';
  const PAGE = 'page';
  const FREE = 'free';
  const BLANK = '';

  let { items, oncreate, ondone }: Props = $props();

  let route = $state('');
  let item = $state(BLANK);

  const sections = $derived(items.filter((entry) => entry.category === SECTION && entry.tier === FREE));
  const pages = $derived(items.filter((entry) => entry.category === PAGE));

  async function create(event: Event) {
    event.preventDefault();
    if (!route.trim()) {
      return;
    }
    await oncreate(route, item === BLANK ? null : item);
    route = '';
    item = BLANK;
    ondone();
  }
</script>

<form class="panel" onsubmit={(event) => event.preventDefault()} data-testid="new-page-form">
  <label>
    <span>Route</span>
    <!-- svelte-ignore a11y_autofocus -->
    <input bind:value={route} placeholder="about" spellcheck="false" autofocus data-testid="new-page-route" />
  </label>
  <label>
    <span>Start from</span>
    <select bind:value={item} data-testid="new-page-template">
      <option value={BLANK}>Blank</option>
      {#if pages.length}
        <optgroup label="Pages">
          {#each pages as entry (entry.id)}<option value={entry.id}>{entry.name}</option>{/each}
        </optgroup>
      {/if}
      <optgroup label="Sections">
        {#each sections as entry (entry.id)}<option value={entry.id}>{entry.name}</option>{/each}
      </optgroup>
    </select>
  </label>
  <button type="submit" class="create" data-testid="new-page-create" use:pending={create}>Create page</button>
</form>

<style>
  .panel {
    display: grid;
    gap: 8px;
    margin: 0 8px 8px;
    padding: 10px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  label {
    display: grid;
    gap: 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  input,
  select {
    height: 26px;
    padding: 0 6px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .create {
    height: 26px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent, #ff5100);
    color: #fff;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }
</style>
