<script lang="ts">
  import { BANDS, MAX_EDITORS, MIN_EDITORS, bandFill, bandLabel, bandLines, bandOf, editorsAt, knobAt, quote } from './bands';
  import { trialNote } from './plan';
  import { formatMoneyExact } from '../../../../../packages/pricing/src/prices';
  import type { Currency } from '../../../../../packages/pricing/src/currency';

  let { currency }: { currency: Currency } = $props();

  const DEFAULT_EDITORS = 12;
  const CENTS = 100;

  let editors = $state(DEFAULT_EDITORS);

  const bill = $derived(quote(editors));
  const active = $derived(bandOf(editors));
  const total = $derived(formatMoneyExact(bill.total, currency));
  const average = $derived(formatMoneyExact(Math.round(bill.average * CENTS) / CENTS, currency));
  const reached = $derived(new Map(bill.lines.map((line) => [line.band, line])));
  const knob = $derived(knobAt(editors));
  const COLUMNS = BANDS.length;

  let track: HTMLDivElement;
  let dragging = false;

  function editorsFrom(event: PointerEvent): number {
    const box = track.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(track).columnGap);
    const column = (box.width - gap * (COLUMNS - 1)) / COLUMNS;
    const x = Math.min(Math.max(event.clientX - box.left, 0), box.width);
    const index = Math.min(Math.floor(x / (column + gap)), COLUMNS - 1);
    const within = Math.min(Math.max((x - index * (column + gap)) / column, 0), 1);

    return editorsAt(index, within);
  }

  function press(event: PointerEvent) {
    dragging = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    editors = editorsFrom(event);
  }

  function drag(event: PointerEvent) {
    if (dragging) {
      editors = editorsFrom(event);
    }
  }

  function release() {
    dragging = false;
  }
</script>

<section class="bands" aria-labelledby="bands-title">
  <header>
    <div class="count">
      <h3 id="bands-title">your editors</h3>
      <output class="number" for="editors" data-testid="editors">{editors}</output>
    </div>
  </header>

  <div class="control" style:--columns={COLUMNS} onpointerdown={press} onpointermove={drag} onpointerup={release} onpointercancel={release} role="presentation">
    <div class="track" bind:this={track} aria-hidden="true">
      {#each BANDS as band (band.from)}
        <span class="segment">
          <span class="fill" style:width="{bandFill(band, editors) * 100}%"></span>
        </span>
      {/each}
    </div>

    <input
      id="editors"
      type="range"
      min={MIN_EDITORS}
      max={MAX_EDITORS}
      step="1"
      bind:value={editors}
      aria-label="your editors"
      aria-valuetext="{editors} {editors === 1 ? 'editor' : 'editors'}, {total} a month"
    />

    <span class="knob" style:--column={knob.column} style:--within={knob.within} aria-hidden="true"></span>
  </div>

  <ol class="list" style:--columns={COLUMNS}>
    {#each BANDS as band (band.from)}
      {@const line = reached.get(band)}
      <li class="band" class:reached={line} class:active={band === active}>
        <span class="label">{bandLabel(band, currency)}</span>
        {#if line}
          <span class="box">{bandLines(line, currency)}</span>
        {:else}
          <span class="box empty" aria-hidden="true"></span>
        {/if}
      </li>
    {/each}
  </ol>

  <div class="sum" aria-live="polite">
    <div class="due">
      <p class="total"><span class="amount" data-testid="total">{total}</span> <span class="unit">/mo</span></p>
      <p class="trial">{trialNote(total)}</p>
    </div>
    <p class="average">{average} per editor on average</p>
  </div>

  <p class="free">clients and viewers are always free</p>
</section>

<style>
  p,
  h3 {
    margin: 0;
  }

  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .bands {
    display: grid;
    gap: 24px;
    margin-top: 16px;
    padding: 28px 24px;
    border-radius: 10px;
    background: #000;
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
  }

  h3 {
    font-size: 16px;
    font-weight: 400;
    opacity: 0.7;
  }

  .number {
    display: block;
    font-size: 72px;
    line-height: 1;
    letter-spacing: -0.05em;
    font-variant-numeric: tabular-nums;
  }

  .control {
    --gap: 8px;
    position: relative;
    display: flex;
    align-items: center;
    height: 36px;
    cursor: pointer;
    touch-action: pan-y;
  }

  .track {
    display: grid;
    grid-template-columns: repeat(var(--columns), 1fr);
    gap: var(--gap);
    width: 100%;
  }

  .segment {
    height: 8px;
    border-radius: 4px;
    background: rgba(240, 238, 233, 0.16);
    overflow: hidden;
  }

  .fill {
    display: block;
    height: 100%;
    background: #ff5100;
  }

  input[type='range'] {
    position: absolute;
    inset: 0;
    width: 100%;
    margin: 0;
    opacity: 0;
    pointer-events: none;
  }

  .knob {
    --column-width: calc((100% - (var(--columns) - 1) * var(--gap)) / var(--columns));
    position: absolute;
    top: 4px;
    left: calc(var(--column) * (var(--column-width) + var(--gap)) + var(--within) * var(--column-width));
    width: 28px;
    height: 28px;
    margin-left: -14px;
    border: 3px solid #000;
    border-radius: 50%;
    background: #ff5100;
    box-shadow: 0 0 0 1px #ff5100;
    pointer-events: none;
  }

  input[type='range']:focus-visible ~ .knob {
    box-shadow: 0 0 0 1px #ff5100, 0 0 0 5px rgba(255, 255, 255, 0.85);
  }

  .list {
    display: grid;
    gap: 8px;
  }

  .band {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 16px;
    padding: 10px 14px;
    border-radius: 8px;
    box-shadow: inset 0 0 0 1px rgba(240, 238, 233, 0.12);
    opacity: 0.45;
  }

  .band.reached {
    opacity: 1;
  }

  .band.active {
    box-shadow: inset 0 0 0 1px #ff5100;
    background: rgba(255, 81, 0, 0.1);
  }

  .label {
    font-size: 14px;
    opacity: 0.7;
  }

  .box {
    font-size: 16px;
    font-variant-numeric: tabular-nums;
  }

  .box.empty {
    display: none;
  }

  .sum {
    position: sticky;
    bottom: 8px;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 24px;
    padding: 16px 20px;
    border-radius: 10px;
    background: #141414;
    box-shadow: 0 0 0 1px rgba(240, 238, 233, 0.2);
  }

  .amount {
    font-size: 48px;
    line-height: 1;
    letter-spacing: -0.05em;
    font-variant-numeric: tabular-nums;
  }

  .unit,
  .trial,
  .average {
    opacity: 0.65;
  }

  .free {
    opacity: 0.85;
  }

  @media (min-width: 810px) {
    .bands {
      padding: 40px;
    }

    .number {
      font-size: 96px;
    }

    .control {
      --gap: 24px;
    }

    .list {
      grid-template-columns: repeat(var(--columns), 1fr);
      gap: 24px;
    }

    .band {
      display: grid;
      align-content: start;
      gap: 12px;
      padding: 14px;
    }

    .box {
      padding: 10px 12px;
      border-radius: 6px;
      background: rgba(240, 238, 233, 0.08);
    }

    .box.empty {
      display: block;
      min-height: 41px;
      background: transparent;
      border: 1px dashed rgba(240, 238, 233, 0.12);
    }

    .sum {
      position: static;
      padding: 0;
      background: transparent;
      box-shadow: none;
    }
  }

  @media (min-width: 1200px) {
    .bands {
      padding: 48px;
    }

    .amount {
      font-size: 64px;
    }
  }
</style>
