<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import type { MapScreen } from '../flow-map/types';
  import { Column } from '../flow-map/state-model';
  import { ToHost } from '../messages';
  import { toHost } from './host';
  import { askFlowMap, flowMapHooks, flowMapView, mapOpened } from './flow-map-state.svelte';
  import { SNAP_CONCURRENCY, snapQueue, type SnapJob } from './canvas-snaps';
  import { unsavedSnaps } from './canvas-cache';
  import { sessionSnaps } from './canvas-session';
  import { NOT_FOUND_ROUTE } from './page-states';
  import { COLUMNS, EXPLAINED, Filter, Kind, NORMAL, PREFIX, REASONS, cellOf, fullJobOf, jobOf, type Cell, type Shown } from './flow-state-cells';

  type Row = { screen: MapScreen; cells: Record<Shown, Cell> };

  const REASK_MS = 800;

  let taken = $state(0);
  let query = $state('');
  let filter = $state(Filter.None);
  let detail = $state<{ route: string; column: Shown } | null>(null);
  let seen = $state<string[]>([]);
  let awake = $state(!document.hidden);
  let closer = $state<HTMLButtonElement>();
  let opener: HTMLElement | null = null;

  const queue = snapQueue({ max: SNAP_CONCURRENCY, store: sessionSnaps, capture: (job, signal) => (flowMapHooks.capture ? flowMapHooks.capture(job, signal) : Promise.resolve(null)), changed: keep });

  const map = $derived(flowMapView.map);
  const screens = $derived(map?.screens ?? []);
  const notFoundKey = $derived(`${PREFIX}not-found::${Math.max(0, ...screens.map((screen) => screen.stamp))}`);

  const rows = $derived.by((): Row[] => {
    taken;
    const signedIn = Boolean(flowMapView.sign?.synced);

    return screens.map((screen, order) => {
      const ground = { target: flowMapHooks.targetOf(screen.route), signedIn, order, failed: (key: string) => queue.failed.has(key) };

      return { screen, cells: Object.fromEntries(COLUMNS.map(({ id }) => [id, cellOf(screen, id, ground)])) as Record<Shown, Cell> };
    });
  });

  const has = (row: Row, kind: Kind) => COLUMNS.some(({ id }) => row.cells[id].kind === kind);

  const KEPT: Record<Filter, (row: Row) => boolean> = {
    [Filter.None]: () => true,
    [Filter.Error]: (row) => row.cells[Column.Error].kind === Kind.Missing,
    [Filter.Missing]: (row) => has(row, Kind.Missing),
    [Filter.Cannot]: (row) => has(row, Kind.Cannot)
  };

  const count = (kind: Kind) => rows.reduce((sum, row) => sum + COLUMNS.filter(({ id }) => row.cells[id].kind === kind).length, 0);

  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  const attention = $derived.by(() => {
    const noError = rows.filter(KEPT[Filter.Error]).length;
    const missing = count(Kind.Missing);
    const cannot = count(Kind.Cannot);

    return [
      { id: Filter.Error, n: noError, text: plural(noError, 'page has no error state', 'pages have no error state') },
      { id: Filter.Missing, n: missing, text: plural(missing, 'missing state', 'missing states') },
      { id: Filter.Cannot, n: cannot, text: `${cannot} cannot be drawn` }
    ].filter((one) => one.n > 0);
  });

  const shown = $derived.by(() => {
    const words = query.trim().toLowerCase();

    return rows.filter((row) => KEPT[filter](row) && `${row.screen.title} ${row.screen.route}`.toLowerCase().includes(words));
  });

  const opened = $derived(detail ? rows.find((row) => row.screen.route === detail!.route) : undefined);
  const openedCell = $derived(opened && detail ? opened.cells[detail.column] : null);
  const fullJob = $derived(openedCell?.job ? fullJobOf(openedCell.job) : null);
  const large = $derived(pictureOf(fullJob?.key) ?? pictureOf(openedCell?.job?.key));

  function pictureOf(key: string | undefined): string | null {
    void taken;

    return key ? (sessionSnaps.get(key)?.url ?? null) : null;
  }

  const notFound = $derived(jobOf(notFoundKey, NOT_FOUND_ROUTE, screens.length, []));

  function keep() {
    taken++;
    const mine = new Map([...sessionSnaps].filter(([key]) => key.startsWith(PREFIX)));
    const entries = unsavedSnaps(mine, (key) => screens.find((screen) => key.startsWith(`${PREFIX}${screen.route}::`))?.sources.slice() ?? []);
    entries.length > 0 && toHost({ kind: ToHost.FlowsCacheSave, entries });
  }

  $effect(() => {
    if (!awake || !flowMapHooks.capture) {
      queue.hold(true);
      return;
    }
    const wanted = rows.filter((row) => seen.includes(row.screen.route)).flatMap((row) => COLUMNS.flatMap(({ id }): SnapJob[] => row.cells[id].job ? [row.cells[id].job!] : []));
    const first = fullJob ? [fullJob] : [];
    const last = seen.includes(NOT_FOUND_ROUTE) ? [notFound] : [];
    untrack(() => {
      queue.hold(false);
      queue.want([...first, ...wanted, ...last], { scale: 1, x: 0, y: 0 }, { w: 1, h: 1 }, first.map((job) => job.key));
    });
  });

  function inView(node: HTMLElement, route: string) {
    const watcher = new IntersectionObserver(([entry]) => {
      const without = seen.filter((one) => one !== route);
      seen = entry.isIntersecting ? [...without, route] : without;
    });
    watcher.observe(node);

    return { destroy: () => watcher.disconnect() };
  }

  async function show(route: string, column: Shown, from: EventTarget | null) {
    opener = from as HTMLElement | null;
    detail = { route, column };
    await tick();
    closer?.focus();
  }

  function close() {
    detail = null;
    opener?.focus();
  }

  const labelOf = (column: Shown) => COLUMNS.find((one) => one.id === column)!.label;

  function askToAdd(screen: MapScreen, column: Shown) {
    flowMapHooks.ask(screen.route, `Add ${labelOf(column).toLowerCase()} handling to the ${screen.route} page (${screen.file}). Nothing in its code shows that state. `);
  }

  function askToChange(screen: MapScreen, column: Shown, cell: Cell) {
    flowMapHooks.ask(screen.route, `About the ${labelOf(column).toLowerCase()} state of the ${screen.route} page (${cell.file}${cell.line ? `:${cell.line}` : ''}): `);
  }

  function escape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !detail) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    close();
  }

  let changedSeen = flowMapView.changed;

  $effect(() => {
    if (flowMapView.changed === changedSeen) {
      return;
    }
    const timer = setTimeout(() => {
      changedSeen = flowMapView.changed;
      askFlowMap();
    }, REASK_MS);

    return () => clearTimeout(timer);
  });

  onMount(() => {
    askFlowMap();

    return () => queue.hold(true);
  });
</script>

<svelte:document onvisibilitychange={() => (awake = !document.hidden)} />
<svelte:window onkeydowncapture={escape} />

<div class="states" data-testid="flow-states">
  <div class="bar">
    <input type="search" placeholder="Search pages" aria-label="Search pages" data-testid="states-search" bind:value={query} />
    {#if attention.length > 0}
      <span class="attention">Needs attention</span>
      {#each attention as one (one.id)}
        <button type="button" class="chip" class:on={filter === one.id} aria-pressed={filter === one.id} data-testid={`states-filter-${one.id}`} onclick={() => (filter = filter === one.id ? Filter.None : one.id)}>{one.text}</button>
      {/each}
    {/if}
  </div>

  {#if map?.note}
    <p class="note">{map.note}</p>
  {:else if !map}
    <p class="note" role="status">Reading the pages…</p>
  {:else}
    <div class="scroll">
      <div class="grid head">
        <span class="name">Page</span>
        {#each COLUMNS as column (column.id)}<span>{column.label}</span>{/each}
      </div>
      {#each shown as row (row.screen.route)}
        <div class="grid row" data-testid="states-row" data-route={row.screen.route} use:inView={row.screen.route}>
          <span class="name" title={`${row.screen.title} ${row.screen.route}`}>
            <b>{row.screen.title}</b>
            <small>{row.screen.route}</small>
          </span>
          {#each COLUMNS as column (column.id)}
            {@const cell = row.cells[column.id]}
            <div class="box">
              <button type="button" class={`cell ${cell.kind}`} data-testid="states-cell" data-column={column.id} data-kind={cell.kind} aria-label={`${row.screen.route} ${column.label}: ${cell.kind.replace('-', ' ')}`} onclick={(e) => show(row.screen.route, column.id, e.currentTarget)}>
                {#if cell.kind === Kind.Picture}
                  {@const url = pictureOf(cell.job?.key)}
                  {#if url}<img src={url} alt="" loading="lazy" decoding="async" />{:else if seen.includes(row.screen.route)}<span class="wait">drawing…</span>{/if}
                {:else if cell.kind === Kind.Cannot}
                  <span>cannot be drawn<small>{REASONS[cell.why!]}</small></span>
                {:else if cell.kind === Kind.Missing}
                  <span>missing</span>
                {:else if cell.kind === Kind.Unknown}
                  <span>unknown</span>
                {/if}
              </button>
              {#if cell.kind === Kind.Missing}<button type="button" class="add" data-testid="states-add" onclick={() => askToAdd(row.screen, column.id)}>Ask your agent to add it</button>{/if}
            </div>
          {/each}
        </div>
      {:else}
        <p class="note">No page matches.</p>
      {/each}

      <div class="lost" data-testid="states-not-found" use:inView={NOT_FOUND_ROUTE}>
        <div class="cell picture">
          {#if pictureOf(notFound.key)}<img src={pictureOf(notFound.key)} alt="" loading="lazy" decoding="async" />{:else if seen.includes(NOT_FOUND_ROUTE)}<span class="wait">drawing…</span>{/if}
        </div>
        <span><b>Not found</b><small>{map.notFound ?? 'the default of your framework'}, one for the whole app</small></span>
      </div>
    </div>
  {/if}

  {#if opened && openedCell && detail}
    <aside class="detail" data-testid="states-detail" aria-label="State detail">
      <header>
        <button type="button" class="back" data-testid="states-back" onclick={close}>Back</button>
        <h2 title={opened.screen.route}>{opened.screen.route} · {labelOf(detail.column)}</h2>
        <button type="button" class="x" aria-label="Close" data-testid="states-close" bind:this={closer} onclick={close}>×</button>
      </header>
      <div class="large">
        {#if openedCell.kind === Kind.Picture && large}
          <img src={large} alt={`${opened.screen.route}, ${labelOf(detail.column)}`} />
        {:else}
          <span class="wait">{openedCell.kind === Kind.Picture ? 'drawing…' : openedCell.kind.replace('-', ' ')}</span>
        {/if}
      </div>
      <nav aria-label="States of this page">
        {#each COLUMNS as column (column.id)}
          <button type="button" class:on={column.id === detail.column} aria-current={column.id === detail.column} data-testid={`states-tab-${column.id}`} onclick={() => (detail = { route: opened.screen.route, column: column.id })}>{column.label}</button>
        {/each}
      </nav>
      <dl>
        {#if openedCell.kind === Kind.Picture}
          <dt>How it is drawn</dt><dd>{openedCell.how}</dd>
        {:else if openedCell.kind === Kind.Cannot}
          <dt>Cannot be drawn</dt><dd>{openedCell.how}</dd>
        {:else if openedCell.kind === Kind.Missing}
          <dt>Missing</dt><dd>The page needs it and nothing in its code shows it.</dd>
        {:else if openedCell.kind === Kind.Unknown}
          <dt>Unknown</dt><dd>{openedCell.why ? EXPLAINED[openedCell.why] : 'Feega could not tell from the code.'}</dd>
        {:else}
          <dt>Not needed</dt><dd>{detail.column === Column.SignedOut ? 'The page is public.' : 'The page loads nothing that could be in this state.'}</dd>
        {/if}
        <dt>Source</dt><dd><code data-testid="states-source">{openedCell.file}{openedCell.line ? `:${openedCell.line}` : ''}</code></dd>
      </dl>
      <footer>
        {#if openedCell.kind === Kind.Missing}
          <button type="button" class="primary" data-testid="states-detail-add" onclick={() => askToAdd(opened.screen, detail!.column)}>Ask your agent to add it</button>
        {:else}
          <button type="button" class="primary" data-testid="states-detail-ask" onclick={() => askToChange(opened.screen, detail!.column, openedCell)}>Ask your agent to change it</button>
        {/if}
        <button type="button" data-testid="states-open" onclick={() => mapOpened(opened.screen.route)}>Open on canvas</button>
      </footer>
    </aside>
  {/if}
</div>

<style>
  .states {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text);
    font-size: 13px;
    --back: var(--ui-bg, #161616);
    --soft: color-mix(in srgb, var(--ui-text) 60%, transparent);
    --fill: color-mix(in srgb, var(--ui-text) 8%, transparent);
    background: var(--back);
  }
  button,
  input {
    font: inherit;
    color: inherit;
    border: 0;
    border-radius: 999px;
    background: var(--fill);
    padding: 6px 12px;
  }
  button {
    cursor: pointer;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 12px 16px;
  }
  .bar input {
    width: 180px;
  }
  .attention {
    font-weight: 600;
  }
  .chip.on,
  nav button.on {
    background: var(--ui-text);
    color: var(--back);
  }
  .note {
    margin: 0;
    padding: 24px 16px;
    color: var(--soft);
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 0 16px 16px 0;
  }
  .grid {
    display: grid;
    grid-template-columns: 150px repeat(5, minmax(120px, 200px));
    column-gap: 8px;
    min-width: 790px;
  }
  .row {
    margin-bottom: 8px;
  }
  .head {
    position: sticky;
    top: 0;
    z-index: 2;
    padding-bottom: 8px;
    background: var(--back);
    font-weight: 600;
    color: var(--soft);
  }
  .name {
    position: sticky;
    left: 0;
    z-index: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
    padding-left: 16px;
    background: var(--back);
  }
  .name b,
  .name small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name small,
  .lost small {
    color: var(--soft);
    font-size: 12px;
  }
  .box {
    position: relative;
    min-width: 0;
  }
  .cell {
    position: relative;
    display: grid;
    place-items: center;
    box-sizing: border-box;
    width: 100%;
    aspect-ratio: 3 / 2;
    padding: 0;
    overflow: hidden;
    border-radius: 10px;
    text-align: center;
  }
  .cell img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  }
  .cell small {
    display: block;
    color: var(--soft);
  }
  .cell.missing {
    align-content: start;
    padding-top: 18px;
    background: repeating-linear-gradient(45deg, var(--fill) 0 6px, transparent 6px 12px);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, #ffb020 70%, transparent);
  }
  .cell.cannot,
  .cell.unknown {
    background: transparent;
    border: 1px dashed color-mix(in srgb, var(--ui-text) 25%, transparent);
    color: var(--soft);
  }
  .cell.not-needed {
    background: color-mix(in srgb, var(--ui-text) 2%, transparent);
  }
  .add {
    position: absolute;
    bottom: 6px;
    left: 2px;
    right: 2px;
    overflow: hidden;
    padding: 2px 0;
    background: transparent;
    text-decoration: underline;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
  }
  .wait {
    color: var(--soft);
  }
  .lost {
    display: flex;
    align-items: center;
    gap: 12px;
    position: sticky;
    left: 0;
    margin: 8px 0 0 16px;
  }
  .lost .cell {
    width: 180px;
    flex: none;
    background: var(--fill);
  }
  .lost span:last-child {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .detail {
    position: absolute;
    top: 8px;
    right: 8px;
    bottom: 8px;
    z-index: 3;
    display: flex;
    flex-direction: column;
    gap: 12px;
    box-sizing: border-box;
    width: min(470px, calc(100% - 16px));
    padding: 16px;
    overflow: auto;
    border-radius: 16px;
    background: var(--back);
    box-shadow: 0 12px 48px rgba(0, 0, 0, 0.5), inset 0 0 0 1px var(--fill);
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 15px;
  }
  .large {
    display: grid;
    place-items: center;
    flex: none;
    aspect-ratio: 16 / 10;
    overflow: auto;
    border-radius: 10px;
    background: var(--fill);
  }
  .large img {
    align-self: start;
    width: 100%;
  }
  nav,
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  dl {
    display: grid;
    grid-template-columns: 110px 1fr;
    gap: 8px;
    margin: 0;
  }
  dt {
    color: var(--soft);
  }
  dd {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }
  footer {
    margin-top: auto;
  }
  .primary {
    background: #ff5100;
    color: #fff;
  }
</style>
