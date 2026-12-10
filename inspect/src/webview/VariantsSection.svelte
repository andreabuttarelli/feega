<script lang="ts">
  import { ToHost, type Pick } from '../messages';
  import { toHost } from './host';
  import { sourceText } from './page-bridge';
  import SectionHead from './SectionHead.svelte';
  import { builtInKey, isOpen } from './section-folds';
  import { heard } from './variants-motion-state.svelte';
  import { LOCK_HINT, Shape, rowsOf, shapeOf, writeOf } from './variants-section';

  type Props = { pick: Pick; closed: string[]; ontoggle: (key: string) => void };

  let { pick, closed, ontoggle }: Props = $props();

  const key = builtInKey('Variants');

  const usage = $derived(pick.component ? sourceText(pick.component) : null);
  const component = $derived(pick.source.file);
  const data = $derived(heard.variants && heard.variants.usage === usage ? heard.variants : null);
  const rows = $derived(data ? rowsOf(data.axes, data.values, data.dynamic, data.spread) : []);
  const asked = $derived(usage ? JSON.stringify({ component, usage, which: pick.usage }) : null);

  $effect(() => {
    if (asked) {
      toHost({ kind: ToHost.ReadVariants, ask: JSON.parse(asked) });
    }
  });

  function choose(prop: string, value: string) {
    const axis = data?.axes.find((a) => a.prop === prop);
    if (usage && axis) {
      toHost({ kind: ToHost.ApplyProps, ask: { component, usage, which: pick.usage, ...writeOf(axis, value) } });
    }
  }
</script>

{#if rows.length}
  <section data-section="Variants" data-testid="variants">
    {#snippet editStyles()}
      {#if data?.editAt}
        <button type="button" class="edit" data-testid="edit-variant-styles" title="Open the variant definition" onclick={() => toHost({ kind: ToHost.Open, at: data.editAt! })}>Edit variant styles</button>
      {/if}
    {/snippet}
    <SectionHead title="Variants" open={isOpen(closed, key)} ontoggle={() => ontoggle(key)} actions={editStyles} />
    {#if isOpen(closed, key)}
      {#each rows as row (row.prop)}
        <div class="row" data-row={row.prop} title={row.lock ? LOCK_HINT[row.lock] : undefined}>
          <span class="label" title={row.prop}>{row.prop}</span>
          <div class="control">
            {#if shapeOf(row.options) === Shape.Segmented}
              <div class="segmented" role="radiogroup" aria-label={row.prop}>
                {#each row.options as option (option)}
                  <button type="button" role="radio" aria-checked={row.current === option} class:on={row.current === option} class:default={option === row.default} disabled={row.lock !== null} data-option={option} title={option === row.default ? `${option} (default)` : option} onclick={() => choose(row.prop, option)}>{option}</button>
                {/each}
              </div>
            {:else}
              <select class="text" value={row.current ?? ''} disabled={row.lock !== null} aria-label={row.prop} data-field={row.prop} onchange={(e) => choose(row.prop, e.currentTarget.value)}>
                {#if row.current === null}<option value="" disabled>unset</option>{/if}
                {#each row.options as option (option)}
                  <option value={option}>{option}{option === row.default ? ' (default)' : ''}</option>
                {/each}
              </select>
            {/if}
          </div>
          {#if row.lock}<p class="hint" data-testid="variant-lock">{LOCK_HINT[row.lock]}</p>{/if}
        </div>
      {/each}
    {/if}
  </section>
{/if}

<style>
  section {
    --label-w: 72px;
    padding: 0 0 8px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  section:has(:global(> .head [aria-expanded='false'])) {
    padding: 4px 0;
  }

  .row {
    display: grid;
    grid-template-columns: var(--label-w) minmax(0, 1fr);
    align-items: center;
    gap: 4px 8px;
    min-height: 28px;
    padding: 4px 12px;
  }

  .label {
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .control {
    display: flex;
    min-width: 0;
  }

  .hint {
    grid-column: 2;
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .text {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .text:hover {
    border-color: var(--ui-field-border-hover);
  }

  .segmented {
    display: flex;
    flex: 1;
    gap: 2px;
    height: 28px;
    padding: 2px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .segmented button {
    position: relative;
    flex: 1;
    min-width: 0;
    padding: 0 6px;
    border: 0;
    border-radius: 3px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    cursor: pointer;
  }

  .segmented button.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  }

  .segmented button.default::after {
    position: absolute;
    top: 3px;
    right: 3px;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: currentColor;
    opacity: 0.5;
    content: '';
  }

  .segmented button:disabled,
  .text:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .edit {
    padding: 0 6px;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .edit:hover {
    color: var(--ui-text);
  }
</style>
