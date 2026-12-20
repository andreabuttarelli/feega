<script lang="ts">
  import ArrowDownRight from '@lucide/svelte/icons/arrow-down-right';
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import { markdown } from './ai-markdown';
  import { ResultKind, type DashboardResult } from '../host/data/dashboard-run';
  import { ChartType, type Row } from '../host/data/data-model';
  import { chartBox, label, plotOf, text } from './data-view';

  type Props = { result: DashboardResult; onrefresh: () => void };

  let { result, onrefresh }: Props = $props();

  const NO_VALUE = '–';

  let hovered = $state<{ block: number; point: number } | null>(null);

  const pointsAsRows = (points: { x: string; y: number }[]): Row[] => points.map((p) => ({ x: p.x, y: p.y }));
  const numberOf = (value: number | null) => (value === null ? NO_VALUE : Number.isInteger(value) ? value.toLocaleString() : value.toLocaleString(undefined, { maximumFractionDigits: 1 }));
  const deltaOf = (delta: number) => `${delta > 0 ? '+' : ''}${delta}%`;
  const tick = (name: string) => (name.length > 10 ? name.slice(5) : name);
</script>

<div class="dash" data-testid="dashboard-view">
  <header>
    <div class="titles">
      <h2 data-testid="dashboard-title">{result.title}</h2>
      {#if result.description}<p>{result.description}</p>{/if}
    </div>
    <button type="button" class="refresh" title="Refresh" aria-label="Refresh" data-testid="dashboard-refresh" onclick={onrefresh}><RefreshCw size={14} /></button>
  </header>

  <div class="grid">
    {#each result.blocks as block, index (index)}
      {#if block.kind === ResultKind.Metric}
        <section class="tile" data-testid="block-metric">
          <span class="cap">{block.title}</span>
          <span class="value">{numberOf(block.value)}</span>
          {#if block.delta !== null}
            <span class="delta" class:down={block.delta < 0} data-testid="block-delta">{#if block.delta < 0}<ArrowDownRight size={13} />{:else}<ArrowUpRight size={13} />{/if}{deltaOf(block.delta)}</span>
          {/if}
        </section>
      {:else}
        <section class="card" data-testid={`block-${block.kind}`}>
          {#if block.title}<h3>{block.title}</h3>{/if}
          {#if block.kind === ResultKind.Error}
            <div class="error" role="alert"><strong>Could not load this block</strong><span>{block.problem}</span></div>
          {:else if block.kind === ResultKind.Markdown}
            <div class="md">{@html markdown(block.text)}</div>
          {:else if block.kind === ResultKind.List}
            <ul class="list">
              {#each block.items as item, i (i)}
                <li><strong>{item.label}</strong>{#if item.subtitle}<span class="sub">{item.subtitle}</span>{/if}</li>
              {:else}
                <li class="none">No rows.</li>
              {/each}
            </ul>
          {:else if block.kind === ResultKind.Table}
            {#if block.rows.length}
              <div class="scroll">
                <table>
                  <thead><tr>{#each block.columns as column (column)}<th>{label(column)}</th>{/each}</tr></thead>
                  <tbody>
                    {#each block.rows as row, i (i)}
                      <tr>{#each block.columns as column (column)}<td>{text(row[column])}</td>{/each}</tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            {:else}
              <p class="none">No rows.</p>
            {/if}
          {:else if block.kind === ResultKind.Chart}
            {@const plot = plotOf(pointsAsRows(block.points), 'x', 'y')}
            {#if block.points.length}
              <svg viewBox={`0 0 ${chartBox.w} ${chartBox.h}`} role="img" aria-label={block.title || result.title} onpointerleave={() => (hovered = null)}>
                {#each plot.ticks as t (t.y)}
                  <line x1={chartBox.left} x2={chartBox.w - chartBox.right} y1={t.y} y2={t.y} class="rule" />
                  <text x={chartBox.left - 8} y={t.y + 4} class="axis" text-anchor="end">{t.text}</text>
                {/each}
                {#if block.chart === ChartType.Bar}
                  {#each plot.points as p, i (i)}
                    <rect x={p.x - plot.step * 0.32} y={p.y} width={plot.step * 0.64} height={plot.floor - p.y} rx="3" class="bar" class:hot={hovered?.block === index && hovered.point === i} onpointerenter={() => (hovered = { block: index, point: i })} role="presentation" />
                  {/each}
                {:else}
                  <path d={plot.points.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ')} class="stroke" />
                  {#each plot.points as p, i (i)}<circle cx={p.x} cy={p.y} r={hovered?.block === index && hovered.point === i ? 5 : 3} class="dot" onpointerenter={() => (hovered = { block: index, point: i })} role="presentation" />{/each}
                {/if}
                {#each plot.points as p, i (i)}
                  {#if plot.points.length <= 8 || i % Math.ceil(plot.points.length / 8) === 0}<text x={p.x} y={chartBox.h - 8} class="axis" text-anchor="middle">{tick(p.name)}</text>{/if}
                {/each}
                {#if hovered?.block === index}
                  {@const p = plot.points[hovered.point]}
                  <g class="tip" transform={`translate(${Math.min(Math.max(p.x, 60), chartBox.w - 60)},${Math.max(p.y - 12, 22)})`}><rect x="-48" y="-18" width="96" height="22" rx="6" /><text text-anchor="middle" y="-3">{p.name}: {text(p.value)}</text></g>
                {/if}
              </svg>
            {:else}
              <p class="none">No numbers to draw.</p>
            {/if}
          {/if}
        </section>
      {/if}
    {/each}
  </div>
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
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: 12px;
  }

  .tile,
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
    grid-column: 1 / -1;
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

  .scroll {
    overflow: auto;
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

  svg {
    display: block;
    width: 100%;
    height: auto;
  }

  .rule {
    stroke: var(--ui-divider);
  }

  .axis {
    fill: var(--ui-text-3);
    font-size: 10.5px;
  }

  .stroke {
    fill: none;
    stroke: var(--ui-accent);
    stroke-width: 2;
  }

  .dot,
  .bar {
    fill: var(--ui-accent);
  }

  .bar {
    opacity: 0.75;
  }

  .bar.hot {
    opacity: 1;
  }

  .tip rect {
    fill: var(--ui-text);
  }

  .tip text {
    fill: var(--ui-panel);
    font-size: 10.5px;
  }

  .md :global(h1),
  .md :global(h2),
  .md :global(h3) {
    margin: 0 0 8px;
    letter-spacing: -0.01em;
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

  .error {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    border: 1px solid color-mix(in srgb, var(--ui-orange) 40%, transparent);
    border-radius: var(--ui-radius-lg, 10px);
    background: color-mix(in srgb, var(--ui-orange) 8%, transparent);
  }

  .error span {
    color: var(--ui-text-2);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px;
    word-break: break-word;
  }
</style>
