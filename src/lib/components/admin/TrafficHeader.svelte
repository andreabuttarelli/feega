<script lang="ts">
  import AreaChart from './AreaChart.svelte';

  type Delta = { percent: number | null; trend: 'up' | 'down' | 'flat' };
  type Link = { id: string; label: string; active: boolean; href: string };
  type Tile = Link & { value: number; delta: Delta };
  type Header = { periods: Link[]; tiles: Tile[]; points: { day: string; value: number; partial: boolean }[] };

  let { header }: { header: Header } = $props();

  const NO_CHANGE = '0%';
  const NO_DATA = '-';
  const ARROWS = { up: '↑', down: '↓', flat: '' };

  const grouped = new Intl.NumberFormat('en');
  const active = $derived(header.tiles.find((tile) => tile.active) ?? header.tiles[0]);

  function change(delta: Delta) {
    if (delta.percent === null) {
      return NO_DATA;
    }

    return delta.trend === 'flat' ? NO_CHANGE : `${ARROWS[delta.trend]} ${Math.abs(delta.percent)}%`;
  }
</script>

<section class="header" aria-label="Traffic overview">
  <nav class="periods" aria-label="Period">
    {#each header.periods as period (period.id)}
      <a href={period.href} aria-current={period.active ? 'true' : undefined}>{period.label}</a>
    {/each}
  </nav>

  <div class="kpis">
    {#each header.tiles as tile (tile.id)}
      <a class="kpi" href={tile.href} aria-current={tile.active ? 'true' : undefined}>
        <span class="name">{tile.label}</span>
        <span class="figure">
          <span class="number">{grouped.format(tile.value)}</span>
          <span class="delta {tile.delta.trend}">{change(tile.delta)}</span>
        </span>
      </a>
    {/each}
  </div>

  <AreaChart points={header.points} label="{active.label} per day" valueName={active.label} />
</section>

<style>
  .header {
    margin-bottom: 36px;
  }

  .periods {
    display: flex;
    gap: 8px;
    margin-bottom: 14px;
  }

  .periods a {
    padding: 8px 16px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-pill);
    background: var(--fd-card);
    color: var(--sx-ink-2);
    font-size: 14px;
    text-decoration: none;
  }

  .periods [aria-current='true'] {
    border-color: var(--sx-blue);
    color: var(--sx-ink);
  }

  .kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl) var(--sx-radius-xl) 0 0;
    background: var(--fd-card);
    overflow: hidden;
  }

  .kpi {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 20px 24px 16px;
    border-bottom: 2px solid transparent;
    color: var(--sx-ink-2);
    text-decoration: none;
  }

  .kpi[aria-current='true'] {
    border-bottom-color: var(--sx-blue);
    color: var(--sx-ink);
  }

  .name {
    font-size: 14px;
  }

  .figure {
    display: flex;
    align-items: baseline;
    gap: 12px;
  }

  .number {
    font-size: 32px;
    letter-spacing: var(--sx-track-title);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    color: var(--sx-ink);
  }

  .delta {
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }

  .up {
    color: #22c55e;
  }

  .down {
    color: #ef4444;
  }

  .flat {
    color: var(--sx-ink-3);
  }

  a:focus-visible {
    outline: 2px solid var(--sx-blue);
    outline-offset: 2px;
  }
</style>
