<script lang="ts">
  import { Range, type ControlState, type ControlsSpec } from '../host/data/dashboard-controls';
  import { RANGE_LABEL, customReady, withCompare, withDates, withFilter, withRange } from './dashboard-controls-view';

  type Props = { spec: ControlsSpec; current: ControlState; options: Record<string, string[]>; onchange: (next: ControlState) => void };

  let { spec, current, options, onchange }: Props = $props();

  let from = $state(current.from ?? '');
  let to = $state(current.to ?? '');

  const pickDates = () => from && to && onchange(withDates(current, from, to));
</script>

<div class="controls" data-testid="dashboard-controls">
  <div class="ranges" role="radiogroup" aria-label="Date range">
    {#each spec.ranges as range (range)}
      <button type="button" role="radio" aria-checked={current.range === range} class:on={current.range === range} data-testid={`range-${range}`} onclick={() => onchange(withRange(current, range))}>{RANGE_LABEL[range]}</button>
    {/each}
  </div>
  {#if current.range === Range.Custom}
    <div class="dates">
      <input type="date" aria-label="From" data-testid="range-from" bind:value={from} onchange={pickDates} />
      <input type="date" aria-label="To" data-testid="range-to" bind:value={to} onchange={pickDates} />
      {#if !customReady(current)}<span class="hint">Pick both dates</span>{/if}
    </div>
  {/if}
  {#if spec.compare}
    <label class="compare"><input type="checkbox" data-testid="compare-toggle" checked={current.compare} onchange={(event) => onchange(withCompare(current, event.currentTarget.checked))} />Compare to previous</label>
  {/if}
  {#each spec.filters as field (field)}
    <label class="filter">
      <span>{field}</span>
      <select data-testid={`filter-${field}`} value={current.filters[field] ?? ''} onchange={(event) => onchange(withFilter(current, field, event.currentTarget.value))}>
        <option value="">All</option>
        {#each options[field] ?? [] as option (option)}<option value={option}>{option}</option>{/each}
      </select>
    </label>
  {/each}
</div>

<style>
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
  }

  .ranges {
    display: inline-flex;
    padding: 2px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-panel);
  }

  .ranges button {
    padding: 4px 10px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .ranges button.on {
    background: var(--ui-accent);
    color: var(--ui-accent-ink, #fff);
  }

  .dates,
  .compare,
  .filter {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ui-text-2);
  }

  .filter span {
    text-transform: capitalize;
    color: var(--ui-text-3);
  }

  input[type='date'],
  select {
    padding: 4px 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
  }

  .hint {
    color: var(--ui-text-3);
  }
</style>
