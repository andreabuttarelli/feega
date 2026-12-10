<script lang="ts">
  import { retentionTip } from './chart-format';
  import ChartHit from './ChartHit.svelte';

  type Point = { day: number; eligible: number; retained: number; rate: number };

  let { rows }: { rows: Point[] } = $props();

  const WIDTH = 640;
  const HEIGHT = 200;
  const PAD = { left: 40, right: 12, top: 12, bottom: 28 };
  const GRID_RATES = [0, 50, 100];
  const X_TICKS = [1, 7, 14, 21, 30];
  const FULL = 100;

  const plotWidth = WIDTH - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;

  const x = (day: number) => PAD.left + ((day - 1) / Math.max(rows.length - 1, 1)) * plotWidth;
  const y = (rate: number) => PAD.top + plotHeight - (rate / FULL) * plotHeight;

  const points = $derived(rows.filter((point) => point.eligible > 0).map((point) => ({ ...point, x: x(point.day), y: y(point.rate) })));

  const xs = $derived(points.map((point) => point.x));
</script>

<div class="chart">
  <ChartHit {xs} viewWidth={WIDTH} tip={(index) => retentionTip(points[index])} label="Share of new installs active again N days after their first day">
    {#snippet children(active)}
  <svg viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-label="Share of new installs active again N days after their first day">
    {#each GRID_RATES as rate (rate)}
      <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(rate)} y2={y(rate)} class="grid" />
      <text x={PAD.left - 8} y={y(rate) + 4} class="axis" text-anchor="end">{rate}%</text>
    {/each}
    {#each X_TICKS as tick (tick)}
      <text x={x(tick)} y={HEIGHT - 8} class="axis" text-anchor="middle">D{tick}</text>
    {/each}
    {#if points.length}
      <polyline class="line" fill="none" points={points.map((point) => `${point.x},${point.y}`).join(' ')} />
      {#each points as point (point.day)}
        <circle cx={point.x} cy={point.y} r="3" class="dot" />
      {/each}
    {/if}
    {#if active !== null}
      <line class="guide" x1={points[active].x} x2={points[active].x} y1={PAD.top} y2={PAD.top + plotHeight} />
      <circle cx={points[active].x} cy={points[active].y} r="5" class="dot" />
    {/if}
  </svg>
    {/snippet}
  </ChartHit>
</div>
