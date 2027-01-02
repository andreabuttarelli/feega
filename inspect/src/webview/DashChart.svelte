<script lang="ts">
  import { ChartStyle } from '../host/data/dashboard-spec';
  import { BOX, ChartReading, type ChartSize, areaOf, barsOf, compact, frameOf, lineOf, loneIndex, peakOf, rankedAt, seriesColour, shownTicks, type Seriesed } from './dashboard-charts';

  type Series = Seriesed & { dashed?: boolean; colour?: string };
  type Props = { labels: string[]; series: Series[]; chart: ChartStyle; title: string; reading?: ChartReading };

  let { labels, series, chart, title, reading = ChartReading.AsGiven }: Props = $props();

  let hovered = $state<number | null>(null);
  let boxW = $state(0);
  let boxH = $state(0);

  const MIN_W = 160;
  const size = $derived<ChartSize>(boxW >= MIN_W && boxH > 0 ? { w: boxW, h: boxH } : BOX);

  const BARS = [ChartStyle.Bar, ChartStyle.Stacked, ChartStyle.Grouped];
  const frame = $derived(frameOf(labels.length, peakOf(series, chart), size));
  const bars = $derived(BARS.includes(chart) ? barsOf(series, chart, frame) : []);
  const tick = (name: string) => (/^\d{4}-\d{2}-\d{2}/.test(name) ? name.slice(5, 10) : name.length > 10 ? name.slice(5) : name);
  const colourOf = (index: number) => series[index]?.colour ?? seriesColour(index);
  const at = $derived(hovered === null ? null : hovered);
  const ranked = $derived(reading === ChartReading.Ranked);
  const marked = $derived(ranked ? [...new Set([loneIndex(series), at])].filter((i) => i !== null) : []);
  const HALF_TIP = 92;
  const tipX = (x: number) => {
    const beside = ranked ? x + (x < size.w / 2 ? HALF_TIP : -HALF_TIP) : x;

    return Math.min(Math.max(beside, 90), size.w - 90);
  };
  const colourIn = (name: string) => colourOf(series.findIndex((each) => each.name === name));
</script>

{#if labels.length}
  <div class="chart">
    {#if series.length > 1}
      <ul class="legend" data-testid="chart-legend">
        {#each series as one, s (one.name)}
          <li><i class:dashed={one.dashed} style={`--c: ${colourOf(s)}`}></i>{one.name}</li>
        {/each}
      </ul>
    {/if}
    <div class="plot" bind:clientWidth={boxW} bind:clientHeight={boxH}>
    <svg viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={title} onpointerleave={() => (hovered = null)}>
      {#each frame.ticks as t (t.y)}
        <line x1={BOX.left} x2={size.w - BOX.right} y1={t.y} y2={t.y} class="rule" />
        <text x={BOX.left - 8} y={t.y + 4} class="axis" text-anchor="end">{t.text}</text>
      {/each}
      {#if chart === ChartStyle.Area}
        {#each series as one, s (one.name)}
          <path d={areaOf(one.values, frame)} style={`--c: ${colourOf(s)}`} class="area" />
        {/each}
      {/if}
      {#if chart === ChartStyle.Line || chart === ChartStyle.Area}
        {#each series as one, s (one.name)}
          <path d={lineOf(one.values, frame)} style={`--c: ${colourOf(s)}`} class="stroke" class:dashed={one.dashed} />
        {/each}
      {:else}
        {#each bars as bar (`${bar.series}-${bar.index}`)}
          <rect x={bar.x} y={bar.y} width={Math.max(0, bar.w)} height={Math.max(0, bar.h)} rx="2" style={`--c: ${colourOf(bar.series)}`} class="bar" class:hot={at === bar.index} />
        {/each}
      {/if}
      {#each marked as i (i)}
        {#each series as one, s (one.name)}
          <circle cx={frame.xs[i]} cy={frame.yOf(one.values[i]!)} r="3" style={`--c: ${colourOf(s)}`} class="dot" />
        {/each}
      {/each}
      {#each labels as _, i (i)}
        <rect x={frame.xs[i] - frame.step / 2} y={BOX.top} width={frame.step} height={frame.floor - BOX.top} class="hit" onpointerenter={() => (hovered = i)} role="presentation" />
      {/each}
      {#each shownTicks(labels.length, size.w - BOX.left - BOX.right) as i (i)}
        <text x={frame.xs[i]} y={size.h - 8} class="axis" text-anchor="middle">{tick(labels[i])}</text>
      {/each}
      {#if at !== null}
        {@const x = tipX(frame.xs[at])}
        {@const rows = ranked ? rankedAt(series, at) : series}
        <line x1={frame.xs[at]} x2={frame.xs[at]} y1={BOX.top} y2={frame.floor} class="cursor" />
        <g class="tip" transform={`translate(${x},${BOX.top + 4})`} data-testid="chart-tip">
          <rect x="-84" y="0" width="168" height={18 + series.length * 14} rx="6" />
          <text x="-76" y="13" class="tip-head">{labels[at]}</text>
          {#each rows as one, s (one.name)}
            {#if ranked}<circle cx="-74" cy={23 + s * 14} r="3" style={`--c: ${colourIn(one.name)}`} class="dot" />{/if}
            <text x={ranked ? -66 : -76} y={27 + s * 14}>{one.name}: {compact(one.values[at])}</text>
          {/each}
        </g>
      {/if}
    </svg>
    </div>
  </div>
{:else}
  <p class="none">No numbers to draw.</p>
{/if}

<style>
  .chart {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .plot {
    position: relative;
    flex: 1;
    min-height: 180px;
    aspect-ratio: 720 / 260;
  }

  svg {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--ui-text-2);
  }

  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .legend i {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    background: var(--c);
  }

  .legend i.dashed {
    background: none;
    border: 1.5px dashed var(--c);
  }

  .rule {
    stroke: var(--ui-divider);
  }

  .axis {
    fill: var(--ui-text-3);
    font-size: 11px;
  }

  .stroke {
    fill: none;
    stroke: var(--c);
    stroke-width: 2;
    stroke-linejoin: round;
  }

  .stroke.dashed {
    stroke-dasharray: 5 4;
    opacity: 0.8;
  }

  .area {
    fill: var(--c);
    opacity: 0.16;
  }

  .dot {
    fill: var(--c);
  }

  .tip .dot {
    fill: var(--c);
    stroke: var(--ui-panel);
    stroke-width: 0.75;
  }

  .bar {
    fill: var(--c);
    opacity: 0.85;
  }

  .bar.hot {
    opacity: 1;
  }

  .hit {
    fill: transparent;
  }

  .cursor {
    stroke: var(--ui-text-3);
    stroke-dasharray: 2 3;
  }

  .tip rect {
    fill: var(--ui-text);
  }

  .tip text {
    fill: var(--ui-panel);
    font-size: 11px;
  }

  .tip .tip-head {
    font-weight: 600;
  }

  .none {
    margin: 0;
    color: var(--ui-text-3);
  }
</style>
