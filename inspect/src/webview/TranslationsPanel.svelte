<script lang="ts">
  import { tick, untrack } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Columns3 from '@lucide/svelte/icons/columns-3';
  import Globe from '@lucide/svelte/icons/globe';
  import MoveLeft from '@lucide/svelte/icons/arrow-left';
  import MoveRight from '@lucide/svelte/icons/arrow-right';
  import Search from '@lucide/svelte/icons/search';
  import X from '@lucide/svelte/icons/x';
  import { missingLocales, type Row, type Table } from '@feega/site-text/i18n-table';
  import TemplateInput from '../../../packages/cms-ui/src/TemplateInput.svelte';
  import Segmented from './Segmented.svelte';
  import { isOpen, toggled } from './section-folds';
  import { RowFilter, columnsShown, groupsOf, moveColumn, reconcile, rowOfCell, rowsShown, toggleColumn, type ColumnPrefs } from './translations-view';

  type Props = { table: Table; selected: { file: string; key: string } | null; onwrite: (row: string, locale: string, value: string) => void; onclose: () => void };

  let { table, selected, onwrite, onclose }: Props = $props();

  const NO_GROUP_LABEL = 'keys';

  let prefs = $state<ColumnPrefs | null>(null);
  let query = $state('');
  let filter = $state<RowFilter>(RowFilter.All);
  let closed = $state<string[]>([]);
  let menu = $state(false);
  let bumps = $state<Record<string, number>>({});
  let lastWrite: { row: string; locale: string; value: string } | null = null;
  let scroller = $state<HTMLElement>();

  $effect(() => {
    const locales = table.locales;
    prefs = reconcile(untrack(() => prefs), locales);
  });

  const shown = $derived(prefs ? columnsShown(prefs) : table.locales);
  const rows = $derived(rowsShown(table.rows, { query, filter, columns: shown }));
  const groups = $derived(groupsOf(rows));
  const selectedId = $derived(selected ? rowOfCell(table, selected) : null);
  const selectedLocale = $derived(selected ? (table.locales.find((locale) => table.rows.some((row) => row.cells[locale]?.file === selected.file)) ?? null) : null);
  const missingRows = $derived(rowsShown(table.rows, { query: '', filter: RowFilter.Missing, columns: shown }).length);
  const missingIn = (locale: string) => table.rows.filter((row) => missingLocales(row).includes(locale)).length;
  const filters = $derived([{ value: RowFilter.All, label: 'all' }, { value: RowFilter.Missing, label: `missing${missingRows ? ` ${missingRows}` : ''}` }]);

  const nameOf = (code: string) => {
    try {
      return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
    } catch {
      return code;
    }
  };

  const cellId = (row: Row, locale: string) => `${row.id}#${locale}`;

  function commit(row: Row, locale: string, value: string) {
    lastWrite = { row: row.id, locale, value };
    onwrite(row.id, locale, value);
  }

  $effect(() => {
    const rowsNow = table.rows;
    const asked = untrack(() => lastWrite);
    if (!asked) {
      return;
    }
    lastWrite = null;
    const cell = rowsNow.find((row) => row.id === asked.row)?.cells[asked.locale];
    if (cell && cell.value !== asked.value) {
      const id = `${asked.row}#${asked.locale}`;
      bumps = { ...bumps, [id]: (bumps[id] ?? 0) + 1 };
    }
  });

  let scrolledTo: string | null = null;

  $effect(() => {
    const id = selectedId;
    if (!id || id === scrolledTo || !scroller) {
      return;
    }
    scrolledTo = id;
    closed = closed.filter((name) => name !== table.rows.find((row) => row.id === id)?.group);
    void tick().then(() => (scroller?.querySelector('td.here') ?? scroller?.querySelector('tr.on'))?.scrollIntoView({ block: 'center', inline: 'nearest' }));
  });

  function keys(event: KeyboardEvent) {
    const typing = (event.target as HTMLElement | null)?.closest('input, textarea, select');
    if (event.key === 'Escape' && !typing && !event.defaultPrevented) {
      menu ? (menu = false) : onclose();
    }
  }
</script>

<svelte:window onkeydown={keys} onpointerdown={(e) => menu && !(e.target as HTMLElement).closest('.columns-menu, .columns-button') && (menu = false)} />

<section class="panel" data-testid="translations" aria-label="Translations">
  <header>
    <Globe size={15} />
    <h2>translations</h2>
    <span class="count" data-testid="translations-count">{rows.length === table.rows.length ? table.rows.length : `${rows.length} of ${table.rows.length}`} {table.rows.length === 1 ? 'key' : 'keys'}</span>
    <span class="spacer"></span>
    <button type="button" class="close" title="Close (Esc)" aria-label="Close translations" data-testid="translations-close" onclick={onclose}><X size={15} /></button>
  </header>

  <div class="toolbar">
    <label class="search"><Search size={13} /><input type="search" placeholder="Search keys and text" aria-label="Search translations" bind:value={query} data-testid="translations-search" /></label>
    <div class="filter" data-testid="translations-filter"><Segmented options={filters} bind:value={filter} label="Show" /></div>
    <span class="spacer"></span>
    <div class="columns">
      <button type="button" class="columns-button" class:on={menu} aria-expanded={menu} data-testid="translations-columns" onclick={() => (menu = !menu)}><Columns3 size={14} />Languages<span class="meta">{shown.length} of {table.locales.length}</span></button>
      {#if menu && prefs}
        <div class="columns-menu" role="menu" data-testid="translations-columns-menu">
          {#each prefs.order as locale, index (locale)}
            {@const visible = !prefs.hidden.includes(locale)}
            <div class="column-row" role="menuitemcheckbox" aria-checked={visible}>
              <button type="button" class="toggle" data-testid="column-toggle" data-locale={locale} onclick={() => (prefs = toggleColumn(prefs!, locale))}>
                <span class="box" class:on={visible}>{#if visible}<Check size={10} />{/if}</span>
                <span class="code">{locale}</span><span class="language">{nameOf(locale)}</span>
              </button>
              <button type="button" class="step" aria-label={`Move ${locale} left`} disabled={index === 0} data-testid="column-left" onclick={() => (prefs = moveColumn(prefs!, locale, -1))}><MoveLeft size={12} /></button>
              <button type="button" class="step" aria-label={`Move ${locale} right`} disabled={index === prefs.order.length - 1} data-testid="column-right" onclick={() => (prefs = moveColumn(prefs!, locale, 1))}><MoveRight size={12} /></button>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <div class="scroller" bind:this={scroller} data-testid="translations-scroller">
    {#if !table.rows.length}
      <p class="empty" data-testid="translations-empty">No message files found in this project.</p>
    {:else}
      <table style={`min-width: calc(var(--key-col) + ${shown.length} * var(--cell-min))`}>
        <colgroup><col style="width: var(--key-col)" />{#each shown as locale (locale)}<col />{/each}</colgroup>
        <thead>
          <tr>
            <th class="key">key</th>
            {#each shown as locale (locale)}
              {@const gaps = missingIn(locale)}
              <th data-testid="translations-head" data-locale={locale}><span class="code">{locale}</span><span class="language">{nameOf(locale)}</span>{#if gaps}<span class="gaps" title={`${gaps} missing in ${nameOf(locale)}`}><i class="dot"></i>{gaps}</span>{/if}</th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each groups as group (group.name)}
            {@const open = isOpen(closed, group.name)}
            <tr class="group" data-testid="translations-group">
              <th colspan={shown.length + 1}><button type="button" aria-expanded={open} onclick={() => (closed = toggled(closed, group.name))}>{#if open}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}<span>{group.name || NO_GROUP_LABEL}</span><span class="meta">{group.rows.length}</span></button></th>
            </tr>
            {#if open}
              {#each group.rows as row (row.id)}
                <tr class:on={row.id === selectedId} data-testid="translations-row" data-key={row.key}>
                  <th class="key" scope="row" title={row.key}><span class="name">{row.key}</span></th>
                  {#each shown as locale (locale)}
                    {@const cell = row.cells[locale]}
                    {@const missing = !cell.value?.trim()}
                    <td class:missing class:here={row.id === selectedId && locale === selectedLocale} data-testid="translations-cell" data-locale={locale} data-missing={missing ? 'true' : undefined}>
                      {#if cell.file}
                        {#key bumps[cellId(row, locale)] ?? 0}
                          <TemplateInput value={cell.value ?? ''} label={`${row.key} in ${nameOf(locale)}`} oncommit={(value) => commit(row, locale, value)} />
                        {/key}
                      {:else}
                        <span class="nofile">no {locale} file</span>
                      {/if}
                      {#if missing}<i class="dot" title="Missing translation" data-testid="missing-dot"></i>{/if}
                    </td>
                  {/each}
                </tr>
              {/each}
            {/if}
          {:else}
            <tr><td class="empty" colspan={shown.length + 1}>{filter === RowFilter.Missing && !query ? 'Nothing is missing.' : `Nothing matches "${query}".`}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</section>

<style>
  .panel {
    container-type: inline-size;
    position: absolute;
    inset: 0;
    z-index: 30;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    min-height: 46px;
    padding: 0 14px 0 20px;
  }

  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.04em;
  }

  .count,
  .meta {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
  }

  .spacer {
    flex: 1;
  }

  .close {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .close:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    flex-wrap: wrap;
    padding: 0 14px 10px 20px;
  }

  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1 1 160px;
    max-width: 280px;
    height: 28px;
    padding: 0 10px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-3);
  }

  .search input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
  }

  .filter {
    width: 160px;
  }

  .columns {
    position: relative;
  }

  .columns-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .columns-button:hover,
  .columns-button.on {
    color: var(--ui-text);
  }

  .columns-menu {
    position: absolute;
    top: 32px;
    right: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 230px;
    padding: 6px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px var(--ui-divider),
      0 8px 24px rgb(0 0 0 / 0.28);
  }

  .column-row {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .toggle {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .toggle:hover,
  .step:hover:not(:disabled) {
    background: var(--ui-input);
  }

  .box {
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-xs);
    box-shadow: inset 0 0 0 1px var(--ui-field-border-hover);
    color: var(--ui-accent-ink);
  }

  .box.on {
    background: var(--ui-accent);
    box-shadow: none;
  }

  .step {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .step:disabled {
    opacity: 0.3;
    cursor: default;
  }

  .code {
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: var(--ui-text-xs);
  }

  .language {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .scroller {
    --key-col: 190px;
    --cell-min: 250px;
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
  }

  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
  }

  thead th {
    position: sticky;
    top: 0;
    z-index: 3;
    padding: 0 12px;
    height: 32px;
    background: var(--ui-panel);
    box-shadow: inset 0 -1px var(--ui-divider);
    color: var(--ui-text-2);
    font-weight: 500;
    text-align: left;
    white-space: nowrap;
  }

  thead th .code {
    margin-right: 6px;
    color: var(--ui-text);
  }

  .gaps {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: 8px;
    color: var(--ui-orange);
    font-size: var(--ui-text-xs);
  }

  .dot {
    display: inline-block;
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  th.key {
    position: sticky;
    left: 0;
    z-index: 2;
    padding: 0 12px 0 20px;
    background: var(--ui-panel);
    text-align: left;
    font-weight: 400;
  }

  thead th.key {
    z-index: 4;
  }

  .name {
    display: block;
    overflow: hidden;
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: var(--ui-text-xs);
    color: var(--ui-text-2);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  tr.group th {
    position: sticky;
    left: 0;
    padding: 0 14px;
    height: 30px;
    background: var(--ui-panel);
    text-align: left;
  }

  tr.group button {
    position: sticky;
    left: 14px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  tr.group button:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  td {
    position: relative;
    min-width: var(--cell-min);
    padding: 6px 12px;
    vertical-align: top;
    box-shadow: inset 0 -1px color-mix(in srgb, var(--ui-divider) 60%, transparent);
  }

  tbody tr:not(.group) th.key {
    padding-top: 12px;
    vertical-align: top;
    box-shadow: inset 0 -1px color-mix(in srgb, var(--ui-divider) 60%, transparent);
  }

  tr.on td,
  tr.on th.key {
    background: color-mix(in srgb, var(--ui-accent) 10%, var(--ui-panel));
  }

  tr.on th.key {
    box-shadow: inset 2px 0 var(--ui-accent);
  }

  td.here {
    box-shadow: inset 0 0 0 1px var(--ui-accent);
  }

  td.missing {
    background: color-mix(in srgb, var(--ui-orange) 7%, transparent);
  }

  td .dot {
    position: absolute;
    top: 10px;
    right: 8px;
    pointer-events: none;
  }

  td :global(.template) {
    padding: 4px 6px;
    border-color: transparent;
    background: transparent;
  }

  td :global(.template:hover),
  td :global(.template:focus-within) {
    border-color: var(--ui-field-border);
    background: var(--ui-input);
  }

  td :global(.template .text) {
    border-bottom-color: transparent;
  }

  td :global(.template .text:focus) {
    border-bottom-color: var(--ui-accent);
  }

  .nofile,
  .empty {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .empty {
    padding: 24px 20px;
    margin: 0;
    text-align: left;
  }

  @container (max-width: 640px) {
    .scroller {
      --key-col: 128px;
      --cell-min: 240px;
    }
  }
</style>
