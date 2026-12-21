<script lang="ts">
  import SectionHead from './SectionHead.svelte';
  import { builtInKey, isOpen } from './section-folds';
  import type { PropControl, PropValue, Variants } from './prop-controls';
  import { EMPTY_ENV, type PropEnv } from './prop-env';
  import { handlersOf, shownControls } from './prop-widgets';
  import PropRow from './PropRow.svelte';

  type Apply = { ready: boolean; usage: boolean; skipped: string[] };
  type Props = { controls: PropControl[]; values: Record<string, unknown>; grid: boolean; variants: Variants; dynamic: string[]; apply: Apply; onchange: (name: string, value: PropValue | undefined) => void; ongrid: (on: boolean) => void; onapply: () => void; closed: string[]; ontoggle: (key: string) => void; touched?: string[]; env?: PropEnv };

  let { controls, values, grid, variants, dynamic, apply, onchange, ongrid, onapply, closed, ontoggle, touched = [], env = EMPTY_ENV }: Props = $props();

  const key = builtInKey('Props');

  const applyTitle = $derived(!apply.usage ? 'Select the instance on the page to write its props back' : !apply.ready ? 'Edit a prop first' : 'Write the edited props into the source where this instance is used');
  const skippedNote = $derived(apply.skipped.length ? `Not written: ${apply.skipped.join(', ')} (callbacks and children stay in code).` : null);

  const shown = $derived(variants.variants?.length ?? 0);
  const note = $derived(variants.dropped.length ? `Showing ${shown} of ${variants.total} combinations. Left out: ${variants.dropped.join(', ')}.` : `${shown} combinations.`);

  const handlers = $derived(handlersOf(controls));
</script>

<section data-section="Props" data-testid="component-props">
  {#snippet variantsToggle()}
    <button type="button" class="grid" class:on={grid} aria-pressed={grid} data-testid="variants-toggle" onclick={() => ongrid(!grid)}>Variants</button>
  {/snippet}
  <SectionHead title="Props" open={isOpen(closed, key)} ontoggle={() => ontoggle(key)} actions={variants.variants ? variantsToggle : undefined} />
  {#if isOpen(closed, key)}
  <div class="apply">
    <button type="button" class="grid" data-testid="apply-props" disabled={!apply.ready} title={applyTitle} onclick={onapply}>Apply to page</button>
    {#if skippedNote}<span class="note" data-testid="apply-skipped">{skippedNote}</span>{/if}
  </div>
  {#if grid && variants.variants}<p class="note" data-testid="variants-note">{note}</p>{/if}
  {#each shownControls(controls) as control (control.name)}
    <PropRow {control} value={values[control.name]} {env} edited={touched.includes(control.name) && values[control.name] !== undefined} onchange={(value) => onchange(control.name, value)} onreset={() => onchange(control.name, undefined)} />
    {#if dynamic.includes(control.name)}<p class="note" data-testid="dynamic-{control.name}">{control.name} is an expression in the usage: showing the default.</p>{/if}
  {/each}
  {#if handlers.length}
    <details class="handlers" data-testid="prop-handlers">
      <summary>{handlers.length} handled in code</summary>
      {#each handlers as handler (handler.name)}<p class="note" data-field={handler.name}>{handler.name}: handled in code</p>{/each}
    </details>
  {/if}
  {/if}
</section>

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

  .grid {
    height: 22px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  .grid.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .apply {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 0 12px 6px;
  }

  .grid:disabled {
    opacity: 0.5;
  }

  .note {
    margin: 0;
    padding: 0 12px 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .handlers {
    padding: 0 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .handlers .note {
    padding: 0 0 2px 8px;
  }
</style>
