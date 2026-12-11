<script lang="ts">
  import { areaPath, linePath, niceMax, shortDay, splitPartial } from './area-layout';
  import { labelStep, plotHeight } from './bars-layout';
  import { seriesText, xLabel, type Tip } from './chart-format';
  import ChartHit from './ChartHit.svelte';

  type Point = { day: string; value: number; partial: boolean };

  type Props = { points: Point[]; label: string; valueName: string };

  let { points, label, valueName }: Props = $props();

  const DEFAULT_WIDTH = 640;
  const PAD_LEFT = 44;
  const PAD_RIGHT = 16;
  const PAD_TOP = 12;
  const PAD_BOTTOM = 28;
  const GRID_LINES = 4;
  const FILL_ID = 'traffic-area-fill';

  let measured = $state(0);

  const width = $derived(measured || DEFAULT_WIDTH);
  const plot = $derived(plotHeight(width));
  const height = $derived(PAD_TOP + plot + PAD_BOTTOM);
  const base = $derived(PAD_TOP + plot);
  const plotWidth = $derived(width - PAD_LEFT - PAD_RIGHT);
  const max = $derived(niceMax(Math.max(...points.map((point) => point.value), 0)));
  const slot = $derived(plotWidth / Math.max(points.length - 1, 1));
  const step = $derived(labelStep(slot));
  const xOf = (index: number) => (points.length === 1 ? PAD_LEFT + plotWidth / 2 : PAD_LEFT + index * slot);
  const yOf = (value: number) => base - (value / max) * plot;
  const coords = $derived(points.map((point, index) => ({ x: xOf(index), y: yOf(point.value) })));
  const xs = $derived(coords.map((coord) => coord.x));
  const parts = $derived(splitPartial(points));
  const solid = $derived(parts.solid.map((index) => coords[index]));
  const dashed = $derived(parts.dashed.map((index) => coords[index]));
  const grid = Array.from({ length: GRID_LINES + 1 }, (_, index) => index / GRID_LINES);

  const tip = (index: number): Tip => ({
    title: xLabel('day', points[index].day, false),
    rows: [{ swatch: 'line', label: valueName, value: seriesText('count', points[index].value) }]
  });
</script>

<div class="area">
  <ChartHit {xs} viewWidth={width} {tip} {label} bind:measured>
    {#snippet children(active)}
      <svg viewBox="0 0 {width} {height}" role="img" aria-label={label}>
        <defs>
          <linearGradient id={FILL_ID} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--sx-blue)" stop-opacity="0.28" />
            <stop offset="1" stop-color="var(--sx-blue)" stop-opacity="0" />
          </linearGradient>
        </defs>
        {#each grid as fraction (fraction)}
          <line x1={PAD_LEFT} x2={width - PAD_RIGHT} y1={yOf(fraction * max)} y2={yOf(fraction * max)} class="grid" />
          <text x={PAD_LEFT - 8} y={yOf(fraction * max) + 4} class="axis" text-anchor="end">{seriesText('count', fraction * max)}</text>
        {/each}
        <path d={areaPath([...solid, ...dashed.slice(1)], base)} fill="url(#{FILL_ID})" />
        <path d={linePath(solid)} class="stroke" fill="none" />
        <path d={linePath(dashed)} class="stroke dashed" fill="none" />
        {#each points as point, index (point.day)}
          {#if index % step === 0}
            <text x={xOf(index)} y={height - 8} class="axis" text-anchor="middle">{shortDay(point.day)}</text>
          {/if}
        {/each}
        {#if active !== null}
          <line class="guide" x1={xs[active]} x2={xs[active]} y1={PAD_TOP} y2={base} />
          <circle class="dot" cx={xs[active]} cy={coords[active].y} r="4" />
        {/if}
      </svg>
    {/snippet}
  </ChartHit>
</div>

<style>
  .area {
    padding: 16px;
    border: 1px solid var(--sx-line);
    border-top: 0;
    border-radius: 0 0 var(--sx-radius-xl) var(--sx-radius-xl);
    background: var(--fd-card);
  }

  .stroke {
    stroke: var(--sx-blue);
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }

  .area :global(.swatch.line) {
    background: var(--sx-blue);
  }

  .area :global(.dot) {
    fill: var(--sx-blue);
  }

  .dashed {
    stroke-dasharray: 5 5;
  }
</style>
