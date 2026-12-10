<script lang="ts">
  import { cohortCellText, type Tip } from './chart-format';
  import { centerTooltip } from './chart-hover';
  import ChartTooltip from './ChartTooltip.svelte';

  type Cohort = { week: string; installs: number; cells: { week: number; rate: number | null }[] };

  let { rows, unit = 'Installs' }: { rows: Cohort[]; unit?: string } = $props();

  const FIRST_FOUR = [1, 2, 3, 4];
  const FULL = 100;
  const HEAT_MAX_MIX = 70;
  const TIP_GAP = 6;
  const MOUSE = 'mouse';

  let frame: HTMLDivElement | undefined = $state();
  let cell = $state<HTMLElement | null>(null);
  let text = $state('');
  let anchor = $state({ x: 0, y: 0 });
  let frameWidth = $state(0);
  let tipWidth = $state(0);

  const weeks = $derived(rows[0] ? rows[0].cells.map((item) => item.week) : FIRST_FOUR);

  const heat = (rate: number | null) =>
    rate === null ? undefined : `background: color-mix(in srgb, var(--sx-accent) ${Math.round((rate / FULL) * HEAT_MAX_MIX)}%, transparent)`;

  const tip: Tip = $derived({ title: text, rows: [] });

  function show(target: HTMLElement, cohort: Cohort, week: number, rate: number | null) {
    if (!frame || rate === null) {
      return;
    }

    const box = target.getBoundingClientRect();
    const origin = frame.getBoundingClientRect();

    cell = target;
    text = cohortCellText(cohort, { week, rate });
    anchor = { x: box.left - origin.left + box.width / 2, y: box.bottom - origin.top + TIP_GAP };
  }

  const hide = () => (cell = null);

  function outside(event: PointerEvent) {
    if (!cell?.contains(event.target as Node)) {
      hide();
    }
  }
</script>

<svelte:window onpointerdown={outside} />

<div class="cohort" bind:this={frame} bind:clientWidth={frameWidth}>
  <div class="scroll"><table>
    <thead><tr><th>Cohort</th><th>{unit}</th>{#each weeks as week (week)}<th>+{week} {week === 1 ? 'week' : 'weeks'}</th>{/each}</tr></thead>
    <tbody>
      {#each rows as row (row.week)}
        <tr>
          <td>{row.week}</td><td>{row.installs}</td>
          {#each row.cells as item (item.week)}
            <td
              style={heat(item.rate)}
              tabindex={item.rate === null ? undefined : 0}
              aria-label={item.rate === null ? undefined : cohortCellText(row, { week: item.week, rate: item.rate })}
              onpointerenter={(event) => show(event.currentTarget, row, item.week, item.rate)}
              onpointerdown={(event) => show(event.currentTarget, row, item.week, item.rate)}
              onpointerleave={(event) => event.pointerType === MOUSE && hide()}
              onfocus={(event) => show(event.currentTarget, row, item.week, item.rate)}
              onblur={hide}
            >{item.rate === null ? '-' : `${item.rate}%`}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table></div>
  <ChartTooltip {tip} left={centerTooltip(anchor.x, tipWidth, frameWidth)} top={anchor.y} visible={cell !== null} bind:width={tipWidth} />
</div>
