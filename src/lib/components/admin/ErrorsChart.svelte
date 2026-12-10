<script lang="ts">
  import './flow.css';
  import { OTHER_CLASS } from '$lib/admin/errors';
  import { labelStep, plotHeight } from './bars-layout';
  import { errorsTip, type Tip } from './chart-format';
  import ChartHit from './ChartHit.svelte';

  type Day = { day: string; total: number; byClass: Record<string, number>; inOther: Record<string, number> };

  let { days, classes }: { days: Day[]; classes: string[] } = $props();

  const DEFAULT_WIDTH = 640;
  const PAD_LEFT = 40;
  const PAD_RIGHT = 12;
  const PAD_TOP = 12;
  const PAD_BOTTOM = 28;
  const GRID_LINES = 3;
  const BAR_GAP = 0.25;

  const PALETTE = [
    'var(--fx-orange)',
    'var(--fx-blue)',
    'var(--fx-lost)',
    'var(--fx-kept)',
    'color-mix(in srgb, var(--fx-orange) 50%, var(--fd-card))',
    'color-mix(in srgb, var(--fx-blue) 50%, var(--fd-card))'
  ];
  const OTHER_COLOR = 'var(--sx-ink-3)';

  let measured = $state(0);

  const width = $derived(measured || DEFAULT_WIDTH);
  const plot = $derived(plotHeight(width));
  const height = $derived(PAD_TOP + plot + PAD_BOTTOM);
  const slot = $derived((width - PAD_LEFT - PAD_RIGHT) / Math.max(days.length, 1));
  const max = $derived(Math.max(1, ...days.map((day) => day.total)));
  const step = $derived(labelStep(slot));
  const xs = $derived(days.map((_, index) => PAD_LEFT + index * slot + slot / 2));
  const grid = Array.from({ length: GRID_LINES + 1 }, (_, index) => index / GRID_LINES);

  const colorOf = (name: string) => (name === OTHER_CLASS ? OTHER_COLOR : PALETTE[classes.indexOf(name) % PALETTE.length]);
  const yOf = (value: number) => PAD_TOP + plot - (value / max) * plot;

  function stacks(day: Day) {
    let used = 0;

    return classes.flatMap((name) => {
      const value = day.byClass[name] ?? 0;
      const from = used;

      used += value;

      return value > 0 ? [{ name, value, from }] : [];
    });
  }

  const tip = (index: number): Tip => errorsTip(days[index], classes);
</script>

<div class="chart">
  <ChartHit {xs} viewWidth={width} {tip} label="Errors per day by class" bind:measured>
    {#snippet children(active)}
      <svg viewBox="0 0 {width} {height}" role="img" aria-label="Errors per day by class">
        {#each grid as fraction (fraction)}
          <line x1={PAD_LEFT} x2={width - PAD_RIGHT} y1={yOf(fraction * max)} y2={yOf(fraction * max)} class="grid" />
          <text x={PAD_LEFT - 8} y={yOf(fraction * max) + 4} class="axis" text-anchor="end">{Math.round(fraction * max)}</text>
        {/each}
        {#each days as day, index (day.day)}
          {#each stacks(day) as part (part.name)}
            <rect
              x={PAD_LEFT + index * slot + (slot * BAR_GAP) / 2}
              y={yOf(part.from + part.value)}
              width={slot * (1 - BAR_GAP)}
              height={yOf(part.from) - yOf(part.from + part.value)}
              style="fill: {colorOf(part.name)}"
              opacity={active === null || active === index ? 1 : 0.55}
            />
          {/each}
          {#if index % step === 0}
            <text x={xs[index]} y={height - 8} class="axis" text-anchor="middle">{day.day.slice(5)}</text>
          {/if}
        {/each}
        {#if active !== null}
          <line class="guide" x1={xs[active]} x2={xs[active]} y1={PAD_TOP} y2={PAD_TOP + plot} />
        {/if}
      </svg>
    {/snippet}
  </ChartHit>
  <p class="legend">
    {#each classes as name (name)}
      <span class="key"><i style="background: {colorOf(name)}"></i>{name}</span>
    {/each}
  </p>
</div>

<style>
  .legend {
    flex-wrap: wrap;
  }

  .key {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .key i {
    width: 10px;
    height: 10px;
    border-radius: 2px;
  }
</style>
