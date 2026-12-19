<script lang="ts">
  import { BANDS, MAX_EDITORS, MIN_EDITORS, bandFill, bandLabel, bandLines, bandOf, quote } from './bands';
  import { CloudInterval, ANNUAL_SAVING_PERCENT, formatMoneyExact } from '../../../../../packages/pricing/src/prices';
  import type { Currency } from '../../../../../packages/pricing/src/currency';

  let { currency }: { currency: Currency } = $props();

  const DEFAULT_EDITORS = 12;
  const CENTS = 100;
  const INTERVALS = [CloudInterval.Monthly, CloudInterval.Annual];

  let editors = $state(DEFAULT_EDITORS);
  let interval = $state(CloudInterval.Monthly);

  const bill = $derived(quote(editors, interval));
  const active = $derived(bandOf(editors));
  const total = $derived(formatMoneyExact(bill.total, currency));
  const average = $derived(formatMoneyExact(Math.round(bill.average * CENTS) / CENTS, currency));
  const reached = $derived(new Map(bill.lines.map((line) => [line.band, line])));
  const intervalName = (option: CloudInterval) => (option === CloudInterval.Annual ? `annual −${ANNUAL_SAVING_PERCENT}%` : 'monthly');
  const span = (index: number) => (BANDS[index + 1]?.from ?? MAX_EDITORS) - BANDS[index].from;
</script>

<section class="bands" aria-labelledby="bands-title">
  <header>
    <div class="count">
      <h3 id="bands-title">your editors</h3>
      <output class="number" for="editors" data-testid="editors">{editors}</output>
    </div>

    <div class="interval" role="group" aria-label="billing interval">
      {#each INTERVALS as option (option)}
        <button type="button" class:on={interval === option} aria-pressed={interval === option} onclick={() => (interval = option)}>{intervalName(option)}</button>
      {/each}
    </div>
  </header>

  <div class="control">
    <div class="track" aria-hidden="true">
      {#each BANDS as band, index (band.from)}
        <span class="segment" style:flex-grow={span(index)}>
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
  </div>

  <ol class="list">
    {#each BANDS as band (band.from)}
      {@const line = reached.get(band)}
      <li class="band" class:reached={line} class:active={band === active}>
        <span class="label">{bandLabel(band, currency, interval)}</span>
        {#if line}
          <span class="box">{bandLines(line, currency, interval)}</span>
        {:else}
          <span class="box empty" aria-hidden="true"></span>
        {/if}
      </li>
    {/each}
  </ol>

  <div class="sum" aria-live="polite">
    <p class="total"><span class="amount" data-testid="total">{total}</span> <span class="unit">{interval === CloudInterval.Annual ? '/mo, billed yearly' : '/mo'}</span></p>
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

  .interval {
    display: inline-flex;
    gap: 4px;
    padding: 3px;
    border-radius: 100px;
    box-shadow: inset 0 0 0 1px rgba(240, 238, 233, 0.3);
  }

  .interval button {
    min-height: 32px;
    padding: 0 14px;
    border: 0;
    border-radius: 100px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 14px;
    opacity: 0.65;
    cursor: pointer;
  }

  .interval button:hover {
    opacity: 1;
  }

  .interval button.on {
    background: rgba(240, 238, 233, 0.14);
    opacity: 1;
  }

  .interval button:focus-visible {
    outline: 2px solid #ff5100;
    outline-offset: 2px;
  }

  .control {
    position: relative;
    display: flex;
    align-items: center;
    height: 36px;
  }

  .track {
    display: flex;
    gap: 3px;
    width: calc(100% - 28px);
    margin: 0 14px;
  }

  .segment {
    flex-basis: 0;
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
    background: transparent;
    appearance: none;
    cursor: pointer;
    touch-action: pan-y;
  }

  input[type='range']::-webkit-slider-runnable-track {
    height: 36px;
    background: transparent;
  }

  input[type='range']::-moz-range-track {
    height: 36px;
    background: transparent;
  }

  input[type='range']::-webkit-slider-thumb {
    width: 28px;
    height: 28px;
    margin-top: 4px;
    border: 3px solid #000;
    border-radius: 50%;
    background: #ff5100;
    box-shadow: 0 0 0 1px #ff5100;
    appearance: none;
  }

  input[type='range']::-moz-range-thumb {
    width: 22px;
    height: 22px;
    border: 3px solid #000;
    border-radius: 50%;
    background: #ff5100;
    box-shadow: 0 0 0 1px #ff5100;
  }

  input[type='range']:focus-visible {
    outline: none;
  }

  input[type='range']:focus-visible::-webkit-slider-thumb {
    box-shadow: 0 0 0 1px #ff5100, 0 0 0 5px rgba(255, 255, 255, 0.85);
  }

  input[type='range']:focus-visible::-moz-range-thumb {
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

    .list {
      grid-template-columns: repeat(5, 1fr);
      gap: 12px;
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
