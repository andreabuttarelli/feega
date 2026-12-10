<script lang="ts">
  import { labelStep, notesFit, plotHeight } from './bars-layout';
  import { axisText, seriesText, xLabel, type SeriesKind, type Tip, type XUnit } from './chart-format';
  import ChartHit from './ChartHit.svelte';

  type Point = { day: string; value: number; total?: number; partial?: boolean; note?: string };

  type Props = { points: Point[]; label: string; kind?: SeriesKind; currency?: string; unit?: XUnit; valueName?: string; totalName?: string; noteName?: string };

  let { points, label, kind = 'count', currency = 'eur', unit = 'day', valueName = 'Per day', totalName = 'Cumulative', noteName = '' }: Props = $props();

  const DEFAULT_WIDTH = 640;
  const PAD_LEFT = 40;
  const PAD_RIGHT_TOTAL = 40;
  const PAD_RIGHT = 12;
  const PAD_TOP = 12;
  const NOTE_STRIP = 18;
  const NOTE_Y = 14;
  const PAD_BOTTOM = 28;
  const GRID_LINES = 3;
  const BAR_GAP = 0.25;

  let measured = $state(0);

  const width = $derived(measured || DEFAULT_WIDTH);
  const hasTotal = $derived(points.some((point) => point.total !== undefined));
  const padRight = $derived(hasTotal ? PAD_RIGHT_TOTAL : PAD_RIGHT);
  const plotWidth = $derived(width - PAD_LEFT - padRight);
  const slot = $derived(plotWidth / Math.max(points.length, 1));
  const showNotes = $derived(notesFit(points.flatMap((point) => (point.note ? [point.note] : [])), slot));
  const top = $derived(showNotes ? PAD_TOP + NOTE_STRIP : PAD_TOP);
  const plot = $derived(plotHeight(width));
  const height = $derived(top + plot + PAD_BOTTOM);
  const maxValue = $derived(Math.max(1, ...points.map((point) => point.value)));
  const maxTotal = $derived(Math.max(1, ...points.map((point) => point.total ?? 0)));
  const step = $derived(labelStep(slot));
  const yOf = (value: number, max: number) => top + plot - (value / max) * plot;
  const xOf = (index: number) => PAD_LEFT + index * slot + slot / 2;
  const grid = Array.from({ length: GRID_LINES + 1 }, (_, index) => index / GRID_LINES);
  const xs = $derived(points.map((_, index) => xOf(index)));
  const format = (value: number) => axisText(kind, value, currency);

  function tip(index: number): Tip {
    const point = points[index];
    const rows: Tip['rows'] = [{ swatch: 'bar', label: valueName, value: seriesText(kind, point.value, currency) }];

    if (point.total !== undefined) {
      rows.push({ swatch: 'line', label: totalName, value: seriesText(kind, point.total, currency) });
    }

    if (point.note) {
      rows.push({ swatch: 'none', label: noteName || 'Growth', value: point.note });
    }

    return { title: xLabel(unit, point.day, !!point.partial), rows };
  }

  const linePoints = $derived(points.map((point, index) => `${xOf(index)},${yOf(point.total ?? 0, maxTotal)}`).join(' '));
</script>

<div class="chart">
  <ChartHit {xs} viewWidth={width} {tip} {label} bind:measured>
    {#snippet children(active)}
    <svg viewBox="0 0 {width} {height}" role="img" aria-label={label}>
      {#each grid as fraction (fraction)}
        <line x1={PAD_LEFT} x2={width - padRight} y1={yOf(fraction * maxValue, maxValue)} y2={yOf(fraction * maxValue, maxValue)} class="grid" />
        <text x={PAD_LEFT - 8} y={yOf(fraction * maxValue, maxValue) + 4} class="axis" text-anchor="end">{format(Math.round(fraction * maxValue))}</text>
        {#if hasTotal}
          <text x={width - padRight + 8} y={yOf(fraction * maxTotal, maxTotal) + 4} class="axis" text-anchor="start">{format(Math.round(fraction * maxTotal))}</text>
        {/if}
      {/each}
      {#each points as point, index (point.day)}
        <rect class={point.partial ? 'bar partial' : 'bar'} x={PAD_LEFT + index * slot + (slot * BAR_GAP) / 2} y={yOf(point.value, maxValue)} width={slot * (1 - BAR_GAP)} height={top + plot - yOf(point.value, maxValue)} rx="2" />
        {#if showNotes && point.note}
          <text x={xOf(index)} y={NOTE_Y} class="bar-note" text-anchor="middle">{point.note}</text>
        {/if}
        {#if index % step === 0}
          <text x={xOf(index)} y={height - 8} class="axis" text-anchor="middle">{point.day.slice(5)}</text>
        {/if}
      {/each}
      {#if hasTotal && points.length}
        <polyline class="line" fill="none" points={linePoints} />
      {/if}
      {#if active !== null}
        <line class="guide" x1={xs[active]} x2={xs[active]} y1={top} y2={top + plot} />
        {#if hasTotal}
          <circle class="dot" cx={xs[active]} cy={yOf(points[active].total ?? 0, maxTotal)} r="3" />
        {/if}
      {/if}
    </svg>
    {/snippet}
  </ChartHit>
  <p class="legend">
    <span>{valueName}</span>
    {#if hasTotal}<span>{totalName}, right axis</span>{/if}
    {#if showNotes && noteName}<span>{noteName}, above the bars</span>{/if}
  </p>
</div>
