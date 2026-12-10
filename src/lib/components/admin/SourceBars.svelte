<script lang="ts">
  import './flow.css';

  type Row = { id: string; label: string; count: number; active: number | null; share: number; rate: number | null };

  let { rows, unit, empty }: { rows: Row[]; unit: string; empty: string } = $props();

  const NONE = '—';

  const top = $derived(Math.max(1, ...rows.map((row) => Math.max(row.count, row.active ?? 0))));
  const width = (value: number) => `${(value / top) * 100}%`;
  const rate = (row: Row) => (row.rate === null ? NONE : `${row.rate}%`);
  const detail = (row: Row) =>
    [`${row.label}: ${row.count.toLocaleString('en')} ${unit}`, row.active === null ? null : `${row.active.toLocaleString('en')} active`, `${row.share}% of the total`, row.rate === null ? null : `${row.rate}% made a first edit`].filter(Boolean).join(', ');
</script>

{#if rows.length}
  <div class="source-bars">
    <div class="head" aria-hidden="true">
      <span>Source</span><span></span><span>{unit}</span><span>Share</span><span>First edit</span>
    </div>
    <ul>
      {#each rows as row (row.id)}
        <li title={detail(row)} aria-label={detail(row)}>
          <span class="name">{row.label}</span>
          <span class="tracks">
            <span class="track"><span class="part count-fill" style="width: {width(row.count)}"></span></span>
            {#if row.active !== null}
              <span class="track thin"><span class="part active-fill" style="width: {width(row.active)}"></span></span>
            {/if}
          </span>
          <span class="num">{row.count}</span>
          <span class="num dim">{row.share}%</span>
          <span class="num dim">{rate(row)}</span>
        </li>
      {/each}
    </ul>
    {#if rows.some((row) => row.active !== null)}
      <p class="legend"><span class="key count-fill"></span>{unit} <span class="key active-fill"></span>active devices</p>
    {/if}
  </div>
{:else}
  <p class="empty">{empty}</p>
{/if}

<style>
  .source-bars {
    padding: 20px 24px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    font-variant-numeric: tabular-nums;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .head,
  li {
    display: grid;
    grid-template-columns: minmax(90px, 150px) 1fr 56px 56px 72px;
    align-items: center;
    gap: 14px;
    font-size: 14px;
  }

  .head {
    margin-bottom: 14px;
    font-size: 13px;
    color: var(--sx-ink-3);
  }

  .head span:nth-child(n + 3),
  .num {
    text-align: right;
  }

  .dim {
    color: var(--sx-ink-3);
  }

  .tracks {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .track {
    height: 8px;
    border-radius: var(--sx-pill);
    background: var(--sx-line);
    overflow: hidden;
  }

  .track.thin {
    height: 4px;
  }

  .part {
    display: block;
    height: 100%;
    border-radius: var(--sx-pill);
  }

  .count-fill {
    background: var(--fx-orange);
  }

  .active-fill {
    background: var(--fx-blue);
  }

  .legend {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 16px 0 0;
    font-size: 13px;
    color: var(--sx-ink-3);
  }

  .key {
    width: 10px;
    height: 10px;
    border-radius: var(--sx-pill);
  }

  .key:not(:first-child) {
    margin-left: 12px;
  }

  @media (max-width: 767px) {
    .source-bars {
      padding: 16px;
    }

    .head,
    li {
      grid-template-columns: minmax(64px, 96px) 1fr 36px 40px 44px;
      gap: 8px;
    }
  }
</style>
