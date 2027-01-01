<script lang="ts">
  import { paintValue } from './css-value';
  import type { Palette, Pick } from '../messages';
  import ColorPicker from './ColorPicker.svelte';
  import { colourTitle } from './fill-titles';
  import { ROWS, Control, type NumberRow, type Row } from './controls';
  import Field from './Field.svelte';
  import X from '@lucide/svelte/icons/x';
  import type { Scales } from '@feega/live-edit/theme-scales';
  import { scaleFor } from './snap';
  import { SHADOWS, choiceLabel, chosenChoice, clearable, eachOf, labelOf, sameShadow, sliderMax, splittable } from './phone-element';

  type Props = {
    pick: Pick;
    palette: Palette;
    names: string[];
    scales?: Scales | null;
    onpreview: (row: Row, value: string) => void;
    onchange: (row: Row, value: string, token?: string) => void;
  };

  let { pick, palette, names, scales = null, onpreview, onchange }: Props = $props();

  const NORMAL_LEADING = 1.2;

  let colourOpen = $state<string | null>(null);
  let split = $state<string[]>([]);

  const rows = $derived(names.flatMap((name) => eachOf(name, split.includes(name))).map((name) => ROWS.find((row) => row.name === name)!).filter(Boolean));
  const numberOf = (row: NumberRow) => (row.name === 'line-height' && pick.styles['line-height'] === 'normal' ? Math.round(parseFloat(pick.styles['font-size'] ?? '16') * NORMAL_LEADING) : row.read(pick.styles));
  const cssOf = (row: NumberRow, n: number) => `${n}${row.unit === 'px' ? 'px' : ''}`;
  const toggle = (name: string) => (split = split.includes(name) ? split.filter((one) => one !== name) : [...split, name]);
</script>

{#snippet label(row: Row)}
  <span class="label">{labelOf(row)}</span>
  {#if clearable(row) && row.read(pick.styles)}<button type="button" class="clear" aria-label={`Clear ${labelOf(row)}`} data-testid={`phone-clear-${row.name}`} onclick={() => onchange(row, '')}><X size={16} /></button>{/if}
{/snippet}

{#each rows as row (row.name)}
  {#if row.control === Control.Number}
    <div class="num" data-row={row.name}>
      <div class="line">{@render label(row)}</div>
      <Field name={row.name} steps={scaleFor(row.name, scales)} px={numberOf(row)} unit={row.unit} units={row.units} min={row.range.min} max={row.range.max} onpreview={(value) => onpreview(row, value)} onchange={(value) => onchange(row, value)} />
      <input
        class="range"
        type="range"
        min={row.range.min}
        max={sliderMax(row.name, row.range.max)}
        step={row.range.step}
        value={numberOf(row)}
        aria-label={row.name}
        data-testid={`phone-range-${row.name}`}
        oninput={(e) => onpreview(row, cssOf(row, Number(e.currentTarget.value)))}
        onchange={(e) => onchange(row, cssOf(row, Number(e.currentTarget.value)))}
      />
    </div>
  {:else if row.control === Control.Choice}
    <div class="choice" data-row={row.name}>
      <div class="line">{@render label(row)}</div>
      <div class="chips" role="radiogroup" aria-label={row.name}>
        {#each row.choices as choice (choice)}
          {@const on = chosenChoice(row.name, row.read(pick.styles)) === choice}
          <button type="button" role="radio" aria-checked={on} class="pill" class:on data-testid={`phone-choice-${choice}`} data-choice={`${row.name}:${choice}`} onclick={() => onchange(row, choice)}>{choiceLabel(row.name, choice)}</button>
        {/each}
      </div>
    </div>
  {:else if row.control === Control.Colour}
    {@const now = row.read(pick.styles)}
    <div class="colour" data-row={row.name}>
      <button type="button" class="swatch-row" aria-expanded={colourOpen === row.name} data-testid={`phone-colour-${row.name}`} onclick={() => (colourOpen = colourOpen === row.name ? null : row.name)}>
        <span class="label">{labelOf(row)}</span>
        <span class="dot" style:background={paintValue(now ?? '') || undefined}></span>
      </button>
      {#if colourOpen === row.name}
        <div class="picker"><ColorPicker value={now} {palette} title={colourTitle(row.name)} onchange={(p) => (onpreview(row, p.css), onchange(row, p.css, p.token))} onpreview={(css) => onpreview(row, css)} /></div>
      {/if}
    </div>
  {:else if row.control === Control.Shadows}
    <div class="choice" data-row={row.name}>
      <span class="label">{labelOf(row)}</span>
      <div class="chips" role="radiogroup" aria-label={row.name}>
        {#each SHADOWS as shadow (shadow.label)}
          {@const on = sameShadow(row.read(pick.styles), shadow.css)}
          <button type="button" role="radio" aria-checked={on} class="pill" class:on data-choice={`${row.name}:${shadow.label}`} onclick={() => onchange(row, shadow.css)}>{shadow.label}</button>
        {/each}
      </div>
    </div>
  {:else if row.control === Control.Text}
    <div class="num" data-row={row.name}>
      <div class="line">{@render label(row)}</div>
      <input class="words" type="text" autocapitalize="off" autocorrect="off" enterkeyhint="done" aria-label={row.name} value={row.read(pick.styles)} onchange={(e) => onchange(row, e.currentTarget.value)} />
    </div>
  {/if}
{/each}

{#each names.filter(splittable) as name (name)}
  <button type="button" class="pill each" aria-pressed={split.includes(name)} class:on={split.includes(name)} data-testid={`phone-each-${name}`} onclick={() => toggle(name)}>{name === 'radius' ? 'each corner' : `each side, ${labelOf(ROWS.find((row) => row.name === name)!)}`}</button>
{/each}

<style>
  .num {
    display: grid;
    grid-template-columns: 1fr 120px;
    align-items: center;
    gap: 4px 12px;
    min-height: var(--sh-h48);
  }

  .line {
    display: flex;
    align-items: center;
    min-height: var(--sh-h44);
  }

  .clear {
    display: grid;
    place-items: center;
    width: var(--sh-h44);
    height: var(--sh-h44);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
  }

  .words {
    width: 100%;
    height: var(--sh-h48);
    padding: 0 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t16);
    user-select: text;
    -webkit-user-select: text;
  }

  .label {
    color: var(--ui-text-2);
    font-size: var(--sh-t16);
  }

  .num :global(.field) {
    height: var(--sh-h48);
    border-radius: 14px;
    padding: 0 12px;
  }

  .num :global(.field .value) {
    font-size: var(--sh-t16);
  }

  .num :global(.field .prefix) {
    display: none;
  }

  .range {
    grid-column: 1 / -1;
    width: 100%;
    height: var(--sh-h44);
    margin: 0;
    background: transparent;
    appearance: none;
  }

  .range::-webkit-slider-runnable-track {
    height: 12px;
    border-radius: 6px;
    background: var(--ui-line-strong);
  }

  .range::-webkit-slider-thumb {
    width: var(--sh-h28);
    height: var(--sh-h28);
    margin-top: calc((12px - var(--sh-h28)) / 2);
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.3), 0 1px 3px rgb(0 0 0 / 0.4);
    appearance: none;
  }

  .choice {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .pill {
    min-height: var(--sh-h48);
    padding: 0 18px;
    border: 0;
    border-radius: 24px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t16);
  }

  .each {
    align-self: flex-start;
  }

  .pill:focus,
  .pill:focus-visible,
  .swatch-row:focus {
    outline: none;
  }

  .pill.on {
    background: var(--phone-pick);
    color: #fff;
  }

  .swatch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: var(--sh-h48);
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
  }

  .dot {
    width: var(--sh-h32);
    height: var(--sh-h32);
    border: 2px solid #fff;
    border-radius: 50%;
    background: var(--ui-accent);
  }

  .picker :global(.picker) {
    width: 100%;
    gap: 14px;
    padding: 8px 0;
  }

  .picker :global(.square) {
    height: 180px;
  }

  .picker :global(input[type='range']) {
    height: var(--sh-h28);
  }

  .picker :global(input[type='range']::-webkit-slider-thumb) {
    width: var(--sh-h28);
    height: var(--sh-h28);
  }

  .picker :global(.save) {
    display: none;
  }

  .picker :global(.swatches) {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding-bottom: 4px;
  }

  .picker :global(.swatches .chip) {
    flex: none;
    width: var(--sh-h36);
    min-height: var(--sh-h36);
    height: var(--sh-h36);
    padding: 0;
  }

  .picker :global(input[type='text']) {
    min-height: var(--sh-h48);
    font-size: var(--sh-t16);
  }
</style>
