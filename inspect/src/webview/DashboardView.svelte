<script lang="ts">
  import ArrowDownRight from '@lucide/svelte/icons/arrow-down-right';
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import SecretAsks from './SecretAsks.svelte';
  import { markdown } from './ai-markdown';
  import DashChart from './DashChart.svelte';
  import DashControls from './DashControls.svelte';
  import { ResultKind, type DashboardResult } from '../host/data/dashboard-run';
  import type { ControlState } from '../host/data/dashboard-controls';
  import { arcsOf, compact, sparkOf } from './dashboard-charts';
  import { label, text } from './data-view';
  import { SortDir, nextSorting, sortedRows, type Sorting } from './sorted-rows';
  import ActionDialog from './ActionDialog.svelte';
  import type { ActionNote, ActionPreview, ActionRequest, EditRequest } from './dashboard-actions';
  import { inputOf } from '../host/data/column-types';
  import { ColumnType, type Row } from '../host/data/data-model';
  import { FnOp } from '../host/data/fn-spec';
  import type { Display } from '../host/data/display-spec';
  import { CellView, EditorKind, cellView, editorOf } from './display-cell';
  import { snapshotOf } from './page-snapshot';
  import type { Snippet } from 'svelte';
  import CardTools from './CardTools.svelte';
  import InteractiveCard from './InteractiveCard.svelte';
  import { reportText } from './report-markdown';
  import { openLink } from './chat-links';
  import { EditOp, type ViewEdit } from '../host/data/view-edit-types';
  import { scrollHint } from './scroll-hint';
  import { matchingRows } from './row-search';
  import { columnsAtPointer, spanOfColumns } from '../host/data/card-columns';

  type Props = {
    result: DashboardResult;
    onrefresh: () => void;
    oncontrols?: (state: ControlState) => void;
    preview?: ActionPreview | null;
    note?: ActionNote | null;
    onact?: (request: ActionRequest) => void;
    onenable?: (id: string) => void;
    onconfirm?: (token: string, quiet: boolean) => void;
    onedit?: (request: EditRequest) => void;
    onapprove?: (key: string) => void;
    onsecret?: (key: string) => void;
    onviewsource?: (file: string) => void;
    oncancel?: () => void;
    ondismiss?: () => void;
    onlink?: (url: string) => void;
    onshare?: (html: string) => void;
    onunshare?: () => void;
    onauto?: (on: boolean) => void;
    oncopy?: (text: string) => void;
    header?: Snippet;
    cards?: CardEdit;
  };

  type CardEdit = {
    base: string | null;
    state: Record<string, unknown>;
    onedit: (edit: ViewEdit) => void;
    onchange: (index: number) => void;
    onstate: (key: string, value: unknown) => void;
    onask: (text: string) => void;
  };

  const nothing = () => undefined;

  let { result, onrefresh, oncontrols = nothing, preview = null, note = null, onact = nothing, onenable = nothing, onconfirm = nothing, onedit = nothing, onapprove = nothing, onsecret = nothing, onviewsource = nothing, oncancel = nothing, ondismiss = nothing, onlink, onshare = nothing, onunshare = nothing, onauto = nothing, oncopy = nothing, header, cards }: Props = $props();

  let view = $state<HTMLElement>();
  let dragged = $state<number | null>(null);
  let over = $state<number | null>(null);
  let resizing = $state<{ index: number; columns: number } | null>(null);

  function growFrom(event: PointerEvent, index: number) {
    const edge = event.currentTarget as HTMLElement;
    const card = edge.parentElement!.getBoundingClientRect();
    const grid = edge.closest('.grid')!.getBoundingClientRect();
    edge.setPointerCapture(event.pointerId);
    resizing = { index, columns: columnsAtPointer(event.clientX, card.left, grid.width) };
    edge.onpointermove = (move) => (resizing = { index, columns: columnsAtPointer(move.clientX, card.left, grid.width) });
    edge.onpointerup = () => {
      const columns = resizing?.columns;
      resizing = null;
      edge.onpointermove = null;
      edge.onpointerup = null;
      columns && cards?.onedit({ op: EditOp.Resize, at: index, columns });
    };
  }

  const spanOf = (index: number, span: number) => (resizing?.index === index ? spanOfColumns(resizing.columns) : span);

  function dropOn(index: number) {
    const from = dragged;
    dragged = null;
    over = null;
    from !== null && from !== index && cards?.onedit({ op: EditOp.Move, from, to: index });
  }

  function openReportLink(event: MouseEvent) {
    const copy = (event.target as Element).closest<HTMLElement>('[data-copy]');
    if (copy) {
      void navigator.clipboard?.writeText(copy.parentElement?.querySelector('code')?.textContent ?? '');
      return;
    }
    const chip = (event.target as Element).closest<HTMLElement>('.link-chip');
    chip?.dataset.kind && chip.dataset.id && openLink(chip.dataset.kind, chip.dataset.id, chip.dataset.item);
  }

  const markdownOf = (text: string) => markdown(cards ? reportText(text, cards.base) : text);

  let typed = $state<Record<number, Record<string, string>>>({});

  const NO_VALUE = '–';
  const SPARK = { w: 100, h: 24 };
  const DONUT = { radius: 60, inner: 38 };
  const PERCENT = 100;
  const DATE_CHARS = 10;
  const now = Date.now();

  let sorting = $state<Record<number, Sorting>>({});
  let searching = $state<Record<number, string>>({});

  const SEARCH_FROM_ROWS = 6;
  let editing = $state<{ block: number; row: number; column: string } | null>(null);
  let draft = $state('');
  let adding = $state<number | null>(null);
  let fresh = $state<Record<string, string>>({});

  type Cell = ReturnType<typeof cellView>;

  type Writes = NonNullable<Extract<DashboardResult['blocks'][number], { kind: ResultKind.Table }>['writable']>;

  const typeOf = (writes: Writes, column: string) => writes.types[column] ?? ColumnType.Text;

  function startEdit(block: number, row: number, column: string, current: unknown, editor: EditorKind) {
    editing = { block, row, column };
    const plain = current === null || current === undefined ? '' : String(current);
    draft = editor === EditorKind.Date ? plain.slice(0, DATE_CHARS) : plain;
  }

  const alignOf = (shape: Display | undefined, value: unknown) => shape?.align ?? (typeof value === 'number' ? 'right' : undefined);

  function commitEdit(writes: Writes, rows: Row[], index: number) {
    const at = editing;
    editing = null;
    if (!at) {
      return;
    }
    const value = inputOf(typeOf(writes, at.column), draft);
    value !== rows[at.row][at.column] && onedit({ block: index, op: FnOp.Update, row: at.row, changes: { [at.column]: value } });
  }

  function addRow(writes: Writes, index: number) {
    const changes = Object.fromEntries(writes.columns.filter((column) => (fresh[column] ?? '') !== '').map((column) => [column, inputOf(typeOf(writes, column), fresh[column])]));
    adding = null;
    fresh = {};
    onedit({ block: index, op: FnOp.Create, changes });
  }

  const isNumeric = (rows: Row[], column: string) => rows.length > 0 && rows.every((row) => typeof row[column] === 'number');
  const holdsNumbers = (rows: Row[], column: string) => rows.some((row) => typeof row[column] === 'number') && rows.every((row) => row[column] === null || typeof row[column] === 'number');
  const numberOf = (value: number | null) => (value === null ? NO_VALUE : Number.isInteger(value) ? value.toLocaleString() : value.toLocaleString(undefined, { maximumFractionDigits: 1 }));
  const deltaOf = (delta: number) => `${delta > 0 ? '+' : ''}${delta}%`;
  const entries = $derived(result.blocks.map((block, index) => ({ block, index, heading: block.section && block.section !== result.blocks[index - 1]?.section ? block.section : null })));
  const arrow = (sort: Sorting | undefined, column: string) => (sort?.column === column ? (sort.dir === SortDir.Asc ? ' ↑' : ' ↓') : '');
  const ariaSort = (sort: Sorting | undefined, column: string) => (sort?.column === column ? (sort.dir === SortDir.Asc ? 'ascending' : 'descending') : 'none');
</script>

{#snippet drawn(cell: Cell)}
  {#if cell.kind === CellView.Chip}
    <span class="chip" data-color={cell.color} data-testid="cell-chip">{cell.text}</span>
  {:else if cell.kind === CellView.Check}
    <span class="check" data-on={cell.on} title={cell.text} aria-label={cell.text} data-testid="cell-check">{cell.on ? '✓' : '–'}</span>
  {:else if cell.kind === CellView.Link}
    <a href={cell.href} rel="noopener noreferrer" data-testid="cell-link" onclick={(event) => (event.preventDefault(), onlink?.(cell.href))}>{cell.text}</a>
  {:else if cell.kind === CellView.Initials}
    <span class="avatar" title={cell.name} data-testid="cell-avatar">{cell.text}</span>
  {:else if cell.kind === CellView.Bar}
    <span class="meter" title={cell.text} data-testid="cell-bar"><i style:width={`${cell.share * PERCENT}%`}></i></span>
  {:else}
    <span class:mono={cell.mono} title={cell.tooltip} data-testid="cell-text">{cell.text}</span>
  {/if}
{/snippet}

{#snippet tools(index: number, span: number)}
  {#if cards}
    <span class="edge" role="separator" aria-orientation="vertical" aria-label="Drag to change the width" title="Drag to change the width" data-testid="card-edge" onpointerdown={(event) => (event.preventDefault(), growFrom(event, index))}></span>
    <CardTools {span} ondragstart={(event) => ((dragged = index), event.dataTransfer?.setData('text/plain', String(index)))} ondragend={() => ((dragged = null), (over = null))} onsize={(columns) => cards.onedit({ op: EditOp.Resize, at: index, columns })} onchange={() => cards.onchange(index)} onremove={() => cards.onedit({ op: EditOp.Remove, at: index })} />
  {/if}
{/snippet}

<div class="dash" data-testid="dashboard-view" data-page={result.page ? 'true' : undefined} bind:this={view}>
  {#if header}
    {@render header()}
  {:else}
  <header>
    <div class="titles">
      <h2 data-testid="dashboard-title">{result.title}</h2>
      {#if result.description}<p>{result.description}</p>{/if}
    </div>
    <button type="button" class="refresh" title="Refresh" aria-label="Refresh" data-testid="dashboard-refresh" onclick={onrefresh}><RefreshCw size={14} /></button>
  </header>
  {/if}

  {#if result.page}
    <div class="page-bar" data-testid="page-bar">
      {#if result.share}
        <span class="link" data-testid="page-link">{result.share.url}</span>
        <button type="button" class="act small" data-testid="page-copy" onclick={() => oncopy(result.share!.url)}>Copy link</button>
        <button type="button" class="act small" data-testid="page-unshare" onclick={onunshare}>Stop sharing</button>
      {:else}
        <button type="button" class="act small" data-testid="page-share" onclick={() => view && onshare(snapshotOf(view, result.title, new Date()))}>Share link</button>
      {/if}
      <label class="auto" title="Let agents change this page without asking you first"><input type="checkbox" data-testid="page-auto" checked={result.autoUpdate === true} onchange={(event) => onauto(event.currentTarget.checked)} />Auto-update</label>
    </div>
  {/if}

  {#if note}
    <div class="note" class:bad={!note.ok} role="status" data-testid="action-note">
      <span>{note.message}</span>
      <button type="button" aria-label="Dismiss" data-testid="action-note-dismiss" onclick={ondismiss}>×</button>
    </div>
  {/if}

  <SecretAsks asks={result.secrets ?? []} onallow={onsecret} />

  {#if result.functions}
    {@const fns = result.functions}
    {#if fns.problem}
      <div class="note bad" role="status" data-testid="fn-problem"><span>{fns.problem}</span></div>
    {:else if !fns.approved}
      <div class="approval" data-testid="fn-approval">
        <h3>Approve the functions of this view</h3>
        <p>This view runs code from <button type="button" class="link" data-testid="fn-source" onclick={() => onviewsource(fns.file)}>{fns.file}</button>. Nothing in it runs until you approve this version. A change to the file, or to a file it imports, asks again.</p>
        <ul>{#each fns.names as name (name)}<li data-testid="fn-name"><code>{name}</code> <span class="sub">{fns.reads.includes(name) ? 'reads data, runs without asking' : 'may change data, asks every time'}</span></li>{/each}</ul>
        <button type="button" class="act" data-testid="fn-approve" onclick={() => onapprove(fns.key)}>Approve this version</button>
      </div>
    {/if}
  {/if}

  {#if result.controls}
    <DashControls spec={result.controls} current={result.state} options={result.options} onchange={oncontrols} />
  {/if}

  <div class="grid">
    {#each entries as { block, index, heading } (index)}
      {#if heading}<h3 class="section" data-testid="dashboard-section">{heading}</h3>{/if}
      {#if block.kind === ResultKind.Metric}
        <section class="tile" class:target={over === index} style={`--span: ${spanOf(index, block.span)}`} data-testid="block-metric" ondragover={(event) => cards && dragged !== null && (event.preventDefault(), (over = index))} ondragleave={() => (over = null)} ondrop={() => dropOn(index)}>
          {@render tools(index, block.span)}
          <span class="cap">{block.title}</span>
          <span class="value">{numberOf(block.value)}</span>
          {#if block.delta !== null}
            <span class="delta" class:down={block.delta < 0} data-testid="block-delta">{#if block.delta < 0}<ArrowDownRight size={13} />{:else}<ArrowUpRight size={13} />{/if}{deltaOf(block.delta)}</span>
          {/if}
          {#if block.spark && block.spark.length > 1}
            <svg class="spark" viewBox={`0 0 ${SPARK.w} ${SPARK.h}`} preserveAspectRatio="none" aria-hidden="true" data-testid="block-spark"><path d={sparkOf(block.spark, SPARK.w, SPARK.h)} /></svg>
          {/if}
        </section>
      {:else}
        <section class="card" class:prose={block.kind === ResultKind.Markdown} class:target={over === index} class:fill={block.kind === ResultKind.Chart} style={`--span: ${spanOf(index, block.span)}`} data-testid={`block-${block.kind}`} ondragover={(event) => cards && dragged !== null && (event.preventDefault(), (over = index))} ondragleave={() => (over = null)} ondrop={() => dropOn(index)}>
          {@render tools(index, block.span)}
          {#if block.title}<h3>{block.title}</h3>{/if}
          {#if block.kind === ResultKind.Error && block.waiting}
            <div class="waiting">Shows up once you allow it above</div>
          {:else if block.kind === ResultKind.Error}
            <div class="error" role="alert"><strong>Could not load this block</strong><span>{block.problem}</span></div>
          {:else if block.kind === ResultKind.Interactive}
            <InteractiveCard card={block} saved={cards?.state[block.key]} onstate={(value) => cards?.onstate(block.key, value)} onask={(text) => cards?.onask(text)} onopen={(kind, id) => openLink(kind, id, undefined)} />
          {:else if block.kind === ResultKind.Markdown}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="md" onclick={openReportLink}>{@html markdownOf(block.text)}</div>
          {:else if block.kind === ResultKind.Button}
            <button type="button" class="act" data-testid="block-action" onclick={() => onact({ block: index })}>{block.label}</button>
          {:else if block.kind === ResultKind.Form}
            <form class="form" onsubmit={(event) => (event.preventDefault(), onact({ block: index, input: { ...typed[index] } }))}>
              {#each block.fields as field (field.name)}
                <label><span>{field.label}</span><input data-testid="form-field" type={field.type === 'number' ? 'number' : 'text'} value={typed[index]?.[field.name] ?? ''} oninput={(event) => (typed[index] = { ...typed[index], [field.name]: event.currentTarget.value })} /></label>
              {/each}
              <button type="submit" class="act" data-testid="form-submit">{block.submit}</button>
            </form>
          {:else if block.kind === ResultKind.List}
            <ul class="list">
              {#each block.items as item, i (i)}
                <li><strong>{item.label}</strong>{#if item.subtitle}<span class="sub">{item.subtitle}</span>{/if}</li>
              {:else}
                <li class="none">No rows.</li>
              {/each}
            </ul>
          {:else if block.kind === ResultKind.Table}
            {@const writes = block.writable}
            {@const editable = writes ? block.columns.filter((column) => writes.columns.includes(column)) : []}
            {@const canDelete = writes?.ops.includes(FnOp.Remove) === true}
            {#if block.rows.length > SEARCH_FROM_ROWS}
              <input class="find" type="search" placeholder="Search" aria-label="Search this table" data-testid="table-search" bind:value={searching[index]} />
            {/if}
            {#if block.rows.length}
              <div class="scrollbox"><div class="scroll" use:scrollHint>
                <table>
                  <thead><tr>{#each block.columns as column (column)}<th class="sortable" class:num={isNumeric(block.rows, column)} data-numeric={(!block.display?.[column]?.align && holdsNumbers(block.rows, column)) || undefined} aria-sort={ariaSort(sorting[index], column)} data-testid="table-head" onclick={() => (sorting[index] = nextSorting(sorting[index] ?? null, column))}>{label(column)}{arrow(sorting[index], column)}</th>{/each}{#if block.rowActions || canDelete}<th></th>{/if}</tr></thead>
                  <tbody>
                    {#each matchingRows(sortedRows(block.rows, sorting[index] ?? null), block.columns, searching[index] ?? '') as row, i (i)}
                      {@const at = block.rows.indexOf(row)}
                      <tr>
                        {#each block.columns as column (column)}
                          {@const shape = block.display?.[column]}
                          {@const editor = editorOf(shape, writes ? typeOf(writes, column) : ColumnType.Text)}
                          {#if writes && editable.includes(column) && editing?.block === index && editing.row === at && editing.column === column && editor.kind !== EditorKind.Toggle}
                            <td class="editing" data-align={shape?.align} data-width={shape?.width}>
                              {#if editor.kind === EditorKind.Select}
                                <select data-testid="cell-select" aria-label={label(column)} bind:value={draft} onchange={() => commitEdit(writes, block.rows, index)} onblur={() => (editing = null)} onkeydown={(event) => event.key === 'Escape' && (editing = null)}>
                                  {#each editor.options as option (option)}<option value={option}>{(shape && 'values' in shape && shape.values[option]?.label) || option}</option>{/each}
                                </select>
                              {:else}
                                <input data-testid="cell-input" type={editor.kind === EditorKind.Number ? 'number' : editor.kind === EditorKind.Date ? 'date' : 'text'} aria-label={label(column)} bind:value={draft} onkeydown={(event) => (event.key === 'Enter' ? commitEdit(writes, block.rows, index) : event.key === 'Escape' && (editing = null))} onblur={() => (editing = null)} />
                              {/if}
                            </td>
                          {:else if editable.includes(column) && editor.kind === EditorKind.Toggle}
                            <td class="editable" data-align={shape?.align} data-width={shape?.width}><button type="button" class="toggle" role="switch" aria-checked={row[column] === true} aria-label={label(column)} data-testid="cell-toggle" onclick={() => onedit({ block: index, op: FnOp.Update, row: at, changes: { [column]: row[column] !== true } })}>{@render drawn(cellView(shape, row[column], now))}</button></td>
                          {:else if editable.includes(column)}
                            <td class="editable" role="button" tabindex="0" data-testid="cell-editable" title="Click to edit" data-align={shape?.align ?? alignOf(shape, row[column])} data-width={shape?.width} onclick={() => startEdit(index, at, column, row[column], editor.kind)} onkeydown={(event) => event.key === 'Enter' && startEdit(index, at, column, row[column], editor.kind)}>{@render drawn(cellView(shape, row[column], now))}</td>
                          {:else}
                            <td data-align={shape?.align ?? alignOf(shape, row[column])} data-width={shape?.width}>{#if column === 'Change' && typeof row[column] === 'number'}{deltaOf(row[column] as number)}{:else if shape}{@render drawn(cellView(shape, row[column], now))}{:else}{text(row[column])}{/if}</td>
                          {/if}
                        {/each}
                        {#if block.rowActions || canDelete}<td class="acts">{#each block.rowActions ?? [] as action, a (a)}<button type="button" class="act small" data-testid="row-action" onclick={() => onact({ block: index, rowAction: a, row: at })}>{action}</button>{/each}{#if canDelete}<button type="button" class="act small" data-testid="row-delete" onclick={() => onedit({ block: index, op: FnOp.Remove, row: at })}>Delete</button>{/if}</td>{/if}
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div></div>
            {:else}
              <p class="none">No rows.</p>
            {/if}
            {#if writes?.ops.includes(FnOp.Create)}
              {#if adding === index}
                <form class="adding" onsubmit={(event) => (event.preventDefault(), addRow(writes, index))}>
                  {#each writes.columns as column (column)}
                    <label><span>{label(column)}</span><input data-testid="new-cell" value={fresh[column] ?? ''} oninput={(event) => (fresh = { ...fresh, [column]: event.currentTarget.value })} /></label>
                  {/each}
                  <button type="submit" class="act" data-testid="row-add-submit">Add</button>
                  <button type="button" class="act small" onclick={() => ((adding = null), (fresh = {}))}>Cancel</button>
                </form>
              {:else}
                <button type="button" class="act small add" data-testid="row-add" onclick={() => (adding = index)}>Add row</button>
              {/if}
            {/if}
          {:else if block.kind === ResultKind.Chart}
            <DashChart labels={block.labels} series={block.series} chart={block.chart} title={block.title || result.title} />
          {:else if block.kind === ResultKind.Funnel}
            <ol class="funnel">
              {#each block.steps as step (step.label)}
                <li data-testid="funnel-step">
                  <span class="row"><span>{step.label}</span><span><strong>{step.count.toLocaleString()}</strong>{#if step.step !== null}<span class="muted"> · {step.step}% of the step before</span>{/if}</span></span>
                  <span class="meter"><i style={`width: ${step.overall}%`}></i></span>
                </li>
              {/each}
            </ol>
          {:else if block.kind === ResultKind.Top}
            {@const peak = Math.max(1, ...block.items.map((item) => item.value))}
            <ol class="top">
              {#each block.items as item (item.label)}
                <li data-testid="top-item">
                  <span class="row"><span>{item.label}</span><span><strong>{compact(item.value)}</strong>{#if item.delta !== null}<span class="muted"> {deltaOf(item.delta)}</span>{/if}</span></span>
                  <span class="meter"><i style={`width: ${(item.value / peak) * PERCENT}%`}></i></span>
                </li>
              {:else}
                <li class="none">No rows.</li>
              {/each}
            </ol>
          {:else if block.kind === ResultKind.Donut}
            {@const arcs = arcsOf(block.slices, DONUT.radius, DONUT.inner)}
            {#if arcs.length}
              <div class="donut">
                <svg viewBox={`0 0 ${DONUT.radius * 2} ${DONUT.radius * 2}`} role="img" aria-label={block.title}>{#each arcs as arc (arc.label)}<path d={arc.d} fill={arc.colour} />{/each}</svg>
                <ul>{#each arcs as arc (arc.label)}<li data-testid="donut-slice"><i style={`--c: ${arc.colour}`}></i>{arc.label} <span class="sub">{arc.share}%</span></li>{/each}</ul>
              </div>
            {:else}
              <p class="none">No numbers to draw.</p>
            {/if}
          {:else if block.kind === ResultKind.Cohort}
            {#if block.rows.length}
              <div class="scroll cohort">
                <table>
                  <thead><tr><th>Cohort</th>{#each block.periods as period (period)}<th>{period}</th>{/each}</tr></thead>
                  <tbody>
                    {#each block.rows as row (row.cohort)}
                      <tr><td>{row.cohort}</td>{#each row.cells as cell, i (i)}<td class={cell === null ? 'empty' : 'cell'} style={cell === null ? '' : `--v: ${cell}`} data-testid="cohort-cell">{cell === null ? NO_VALUE : `${cell}%`}</td>{/each}</tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            {:else}
              <p class="none">No rows.</p>
            {/if}
          {/if}
        </section>
      {/if}
    {/each}
  </div>

  {#if preview}
    <ActionDialog {preview} {onenable} {onconfirm} {oncancel} />
  {/if}
</div>

<style>
  .dash {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4, 16px);
    height: 100%;
    overflow: auto;
    padding: 24px 32px 40px;
    box-sizing: border-box;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .dash[data-page] {
    align-items: center;
  }

  .dash[data-page] > * {
    width: 100%;
    max-width: 780px;
  }

  .dash[data-page] h2 {
    font-size: 30px;
    letter-spacing: -0.03em;
  }

  .dash[data-page] .card.prose {
    padding: 0;
    border: 0;
    background: none;
  }

  .page-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    color: var(--ui-text-3);
  }

  .page-bar .link {
    overflow: hidden;
    max-width: 320px;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--ui-mono, monospace);
    font-size: 12px;
  }

  .page-bar .auto {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
    cursor: pointer;
  }

  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .titles p {
    margin: 4px 0 0;
    color: var(--ui-text-3);
  }

  .refresh {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .refresh:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 12px;
    container-type: inline-size;
  }

  .grid > * {
    grid-column: span var(--span, 12);
  }

  @container (max-width: 720px) {
    .grid > * {
      grid-column: span min(12, calc(var(--span, 12) * 2));
    }
  }

  @container (max-width: 480px) {
    .grid > * {
      grid-column: 1 / -1;
    }
  }

  .grid > .section {
    grid-column: 1 / -1;
    margin: 12px 0 0;
    padding-top: 4px;
    color: var(--ui-text-3);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .tile,
  .card,
  .tile {
    position: relative;
  }

  .edge {
    position: absolute;
    top: 0;
    right: -4px;
    bottom: 0;
    z-index: 3;
    width: 8px;
    cursor: ew-resize;
    opacity: 0;
    background: var(--ui-text-3);
    border-radius: 4px;
    transition: opacity var(--ui-dur-fast, 120ms);
    touch-action: none;
  }

  :global(section:hover) > .edge,
  .edge:active {
    opacity: 0.5;
  }

  .fill {
    display: flex;
    flex-direction: column;
  }

  .fill > :global(.chart) {
    flex: 1;
    min-height: 200px;
  }

  .target {
    outline: 2px solid var(--sh-warm, #ff5100);
    outline-offset: -2px;
  }

  .card {
    box-sizing: border-box;
    min-width: 0;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--ui-panel);
  }

  .tile {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 16px;
  }

  .card {
    padding: 16px;
  }

  .cap {
    color: var(--ui-text-3);
  }

  .value {
    font-size: 32px;
    line-height: 1.05;
    font-weight: 600;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
  }

  .delta {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    color: var(--ui-accent);
    font-variant-numeric: tabular-nums;
  }

  .delta.down {
    color: var(--ui-orange, var(--ui-accent));
  }

  h3 {
    margin: 0 0 12px;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .none {
    margin: 0;
    color: var(--ui-text-3);
  }

  .list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .list li {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    border-top: 1px solid var(--ui-divider);
  }

  .list li:first-child {
    border-top: 0;
  }

  .sub {
    color: var(--ui-text-3);
    font-variant-numeric: tabular-nums;
  }

  .scrollbox {
    position: relative;
  }

  .find {
    width: 100%;
    height: var(--sh-h28, 28px);
    margin-bottom: 8px;
    padding: 0 var(--sh-row-pad, 10px);
    border: 0;
    border-radius: var(--sh-r-row, 8px);
    background: var(--sh-hover, #262626);
    color: var(--ui-text);
    font: inherit;
    outline: none;
  }

  .scrollbox::after,
  .scrollbox::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    width: 28px;
    pointer-events: none;
    opacity: 0;
    transition: opacity var(--ui-dur-fast, 120ms);
  }

  .scrollbox::after {
    right: 0;
    background: linear-gradient(to left, var(--ui-panel), transparent);
  }

  .scrollbox::before {
    left: 0;
    z-index: 1;
    background: linear-gradient(to right, var(--ui-panel), transparent);
  }

  .scrollbox[data-more~='end']::after,
  .scrollbox[data-more~='start']::before {
    opacity: 1;
  }

  .scroll {
    overflow: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--ui-text-3) transparent;
  }

  .scrollbox[data-more]:not([data-more='']) .scroll {
    padding-bottom: 6px;
  }

  th.num {
    text-align: right;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th {
    padding: 6px 10px;
    text-align: left;
    color: var(--ui-text-3);
    font-weight: 500;
    text-transform: capitalize;
    white-space: nowrap;
  }

  td {
    padding: 8px 10px;
    border-top: 1px solid var(--ui-divider);
    font-variant-numeric: tabular-nums;
    max-width: 320px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .spark {
    display: block;
    width: 100%;
    height: 24px;
    margin-top: 4px;
    overflow: visible;
  }

  .spark path {
    fill: none;
    stroke: var(--ui-accent);
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
  }

  th.sortable {
    cursor: pointer;
    user-select: none;
  }

  th.sortable:hover {
    color: var(--ui-text);
  }

  .funnel,
  .top {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .funnel li,
  .top li {
    display: grid;
    gap: 4px;
  }

  .row {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-variant-numeric: tabular-nums;
  }

  .row .muted {
    color: var(--ui-text-3);
  }

  .meter {
    display: flex;
    justify-content: flex-start;
    height: 8px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    overflow: hidden;
  }

  .meter i {
    display: block;
    margin: 0;
    height: 100%;
    border-radius: 4px;
    background: var(--ui-accent);
  }

  .donut {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }

  .donut svg {
    width: 120px;
    height: 120px;
    flex: none;
  }

  .donut ul {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-variant-numeric: tabular-nums;
  }

  .donut li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .donut li i {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    background: var(--c);
  }

  .cohort td.cell {
    text-align: center;
    background: color-mix(in srgb, var(--ui-accent) calc(var(--v, 0) * 0.7%), transparent);
  }

  .cohort td.empty {
    text-align: center;
    color: var(--ui-text-3);
  }

  .md :global(h1),
  .md :global(h2),
  .md :global(h3) {
    margin: 0 0 8px;
    letter-spacing: -0.01em;
  }

  .md :global(blockquote) {
    margin: 12px 0;
    padding: 10px 14px;
    border-radius: 0 var(--ui-radius-md, 8px) var(--ui-radius-md, 8px) 0;
    background: color-mix(in srgb, var(--ui-accent) 10%, transparent);
  }

  .md :global(blockquote p) {
    margin: 0;
  }

  .md :global(a) {
    color: var(--ui-accent);
  }

  .md :global(.table-wrap) {
    overflow-x: auto;
    margin: 0 0 12px;
  }

  .md :global(table) {
    border-collapse: collapse;
    font-size: inherit;
  }

  .md :global(th),
  .md :global(td) {
    padding: 6px 12px;
    border: 1px solid var(--ui-divider);
    text-align: left;
    vertical-align: top;
    white-space: normal;
  }

  .md :global(th) {
    color: var(--ui-text-2);
    font-weight: 500;
    white-space: nowrap;
  }

  .md :global(.code) {
    position: relative;
    margin: 0 0 12px;
  }

  .md :global(.copy) {
    position: absolute;
    top: 6px;
    right: 6px;
    padding: 1px 8px;
    border: 0;
    border-radius: var(--ui-radius-xs, 4px);
    background: var(--ui-input-hover);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs, 11px);
    cursor: pointer;
    opacity: 0;
  }

  .md :global(.code:hover .copy),
  .md :global(.copy:focus-visible) {
    opacity: 1;
  }

  .md :global(pre) {
    margin: 0;
    padding: 10px;
    overflow-x: auto;
    border-radius: var(--ui-radius-sm, 6px);
    background: var(--ui-input);
  }

  .md :global(code) {
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: 12px;
  }

  .md :global(p code),
  .md :global(li code) {
    padding: 1px 4px;
    border-radius: var(--ui-radius-xs, 4px);
    background: var(--ui-input);
  }

  .md :global(img) {
    display: block;
    max-width: 100%;
    height: auto;
    border-radius: var(--ui-radius-lg, 10px);
  }

  .md :global(.link-chip) {
    display: inline;
    padding: 1px 6px;
    border: 0;
    border-radius: var(--ui-radius-sm, 6px);
    vertical-align: baseline;
    line-height: inherit;
    background: color-mix(in srgb, var(--ui-text) 10%, transparent);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .md :global(.link-chip:hover) {
    background: color-mix(in srgb, var(--ui-text) 18%, transparent);
  }

  .md :global(hr) {
    margin: 16px 0;
    border: 0;
    border-top: 1px solid var(--ui-border, rgba(128, 128, 128, 0.3));
  }

  .md :global(p) {
    margin: 0 0 8px;
    color: var(--ui-text-2);
    line-height: 1.5;
  }

  .md :global(ul),
  .md :global(ol) {
    margin: 0 0 8px;
    padding-left: 20px;
    color: var(--ui-text-2);
  }

  .act {
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-accent);
    color: var(--ui-on-accent, #fff);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .act:hover {
    filter: brightness(1.08);
  }

  .act.small {
    height: 24px;
    padding: 0 8px;
    background: none;
    border: 1px solid var(--ui-divider);
    color: var(--ui-text);
  }

  .act.small:hover {
    background: var(--ui-hover);
    filter: none;
  }

  .acts {
    text-align: right;
  }

  .editable {
    cursor: text;
  }

  .editable:hover {
    background: var(--ui-hover);
  }

  .editing input,
  .adding input {
    box-sizing: border-box;
    width: 100%;
    height: 24px;
    padding: 0 6px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-bg);
    color: var(--ui-text);
    font: inherit;
  }

  .adding {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 8px;
    margin-top: 10px;
  }

  .adding label {
    display: flex;
    flex-direction: column;
    gap: 2px;
    color: var(--ui-text-3);
  }

  .add {
    margin-top: 10px;
  }

  .approval {
    margin-bottom: 14px;
    padding: 14px 16px;
    border: 1px solid var(--ui-orange);
    border-radius: var(--ui-radius-lg, 10px);
    background: color-mix(in srgb, var(--ui-orange) 8%, transparent);
  }

  .approval h3 {
    margin: 0 0 6px;
  }

  .approval p {
    margin: 0 0 8px;
    color: var(--ui-text-2);
  }

  .approval ul {
    margin: 0 0 10px;
    padding-left: 18px;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .form {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .form label {
    display: grid;
    gap: 4px;
    width: 100%;
    color: var(--ui-text-3);
  }

  .form input {
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-bg);
    color: var(--ui-text);
    font: inherit;
  }

  .note {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    border: 1px solid color-mix(in srgb, var(--ui-accent) 40%, transparent);
    border-radius: var(--ui-radius-lg, 10px);
    background: color-mix(in srgb, var(--ui-accent) 8%, transparent);
  }

  .note.bad {
    border-color: color-mix(in srgb, var(--ui-orange) 40%, transparent);
    background: color-mix(in srgb, var(--ui-orange) 8%, transparent);
  }

  .note button {
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font-size: 16px;
    cursor: pointer;
  }

  .waiting {
    display: grid;
    place-items: center;
    min-height: 72px;
    padding: 14px;
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--ui-input);
    color: var(--ui-text-2);
    text-align: center;
  }

  .error {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    border: 1px solid color-mix(in srgb, var(--ui-danger, #e5484d) 40%, transparent);
    border-radius: var(--ui-radius-lg, 10px);
    background: color-mix(in srgb, var(--ui-danger, #e5484d) 8%, transparent);
  }

  .error span {
    color: var(--ui-text-2);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px;
    word-break: break-word;
  }

  td[data-align='right'] {
    text-align: right;
  }

  td[data-align='center'] {
    text-align: center;
  }

  td[data-width='narrow'] {
    width: 90px;
  }

  td[data-width='medium'] {
    width: 200px;
  }

  td[data-width='wide'] {
    width: 420px;
  }

  .chip {
    display: inline-block;
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--chip, var(--ui-text-3)) 18%, transparent);
    color: var(--chip, var(--ui-text-2));
    font-size: 12px;
    font-weight: 500;
  }

  .chip[data-color='orange'] {
    --chip: #f97316;
  }

  .chip[data-color='blue'] {
    --chip: #3b82f6;
  }

  .chip[data-color='green'] {
    --chip: #22c55e;
  }

  .chip[data-color='red'] {
    --chip: #ef4444;
  }

  .chip[data-color='yellow'] {
    --chip: #eab308;
  }

  .check {
    color: var(--ui-text-2);
  }

  .check[data-on='true'] {
    color: #22c55e;
  }

  .avatar {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-accent) 20%, transparent);
    color: var(--ui-accent);
    font-size: 11px;
    font-weight: 600;
  }

  .meter {
    display: inline-block;
    width: 80px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-border);
    vertical-align: middle;
    overflow: hidden;
  }

  .meter i {
    display: block;
    height: 100%;
    background: var(--ui-accent);
  }

  .mono {
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: 12px;
  }

  .toggle {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    font: inherit;
  }

  td a {
    color: var(--ui-accent);
  }
</style>
