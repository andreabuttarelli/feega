<script lang="ts">
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import FileText from '@lucide/svelte/icons/file-text';
  import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
  import Search from '@lucide/svelte/icons/search';
  import Table2 from '@lucide/svelte/icons/table-2';
  import { DataKind, EMPTY_LINE, isEmpty, matching, type DataLists, type DataSelection } from './data-mode';

  type Props = { lists: DataLists; selection: DataSelection | null; onpick: (selection: DataSelection) => void; onmove?: (dragged: string, onto: string) => void };

  let { lists, selection, onpick, onmove = () => undefined }: Props = $props();

  let dragged: string | null = null;

  let query = $state('');

  const shown = $derived(matching(lists, query));
  const isOn = (kind: DataKind, id: string) => selection?.kind === kind && selection.id === id;
</script>

<nav class="bar" aria-label="Data" data-testid="data-bar">
  <label class="search"><Search size={13} /><input type="search" placeholder="Search" bind:value={query} data-testid="data-bar-search" /></label>

  <div class="scroll">
    {#if isEmpty(lists)}
      <p class="none" data-testid="data-bar-none">{EMPTY_LINE}</p>
    {:else}
      <section data-section="tables">
        <h3>Tables</h3>
        <ul>
          {#each shown.tables as table (table.id)}
            <li><button type="button" class:on={isOn(DataKind.Table, table.id)} data-testid="data-table-item" data-id={table.id} onclick={() => onpick({ kind: DataKind.Table, id: table.id })}><Table2 size={14} /><span class="title">{table.title}</span></button></li>
          {:else}
            <li class="none">{lists.tables.length ? `Nothing matches "${query}"` : 'No tables'}</li>
          {/each}
        </ul>
      </section>

      <section data-section="views">
        <h3>Views</h3>
        <ul>
          {#each shown.views as view (`${view.kind}:${view.id}`)}
            <li ondragover={(event) => event.preventDefault()} ondrop={(event) => (event.preventDefault(), dragged && onmove(dragged, view.id), (dragged = null))}>
              <button type="button" class:on={isOn(view.kind, view.id)} draggable="true" ondragstart={() => (dragged = view.id)} data-testid="data-view-item" data-id={view.id} onclick={() => onpick({ kind: view.kind, id: view.id })}>
                {#if view.page}<span class="page-icon" data-testid="data-view-page"><FileText size={14} /></span>{:else if view.kind === DataKind.Dashboard}<LayoutDashboard size={14} />{:else}<ChartColumn size={14} />{/if}
                <span class="title">{view.title}</span>
              </button>
            </li>
          {:else}
            <li class="none">{lists.views.length ? `Nothing matches "${query}"` : 'No views'}</li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>
</nav>

<style>
  .bar {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    font-size: var(--ui-text-sm);
    color: var(--ui-text);
  }

  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    margin: 10px 10px 4px;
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

  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 6px 6px 10px;
  }

  h3 {
    margin: 10px 8px 4px;
    color: var(--ui-text-3);
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.02em;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 7px 8px;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  li button:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  li button.on {
    background: var(--ui-input);
    color: var(--ui-text);
    box-shadow: inset 2px 0 0 var(--ui-accent);
  }

  li button :global(svg) {
    flex: none;
  }

  li button.on :global(svg) {
    color: var(--ui-accent);
  }

  .title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .none {
    margin: 0;
    padding: 6px 8px;
    color: var(--ui-text-3);
    list-style: none;
  }
</style>
