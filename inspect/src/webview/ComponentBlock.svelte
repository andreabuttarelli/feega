<script lang="ts">
  import { ToHost, type Pick } from '../messages';
  import { toHost } from './host';
  import { Control, layoutOf } from './variant-controls';
  import { previewer } from './variant-preview';
  import { componentNameOf, type VariantView } from './variant-view';
  import { LOCK_HINT } from './variants-section';
  import VariantDropdown from './VariantDropdown.svelte';

  type Props = { pick: Pick; view: VariantView; onpreview: (prop: string, option: string | null) => void; onchoose: (prop: string, option: string) => void };

  let { pick, view, onpreview, onchoose }: Props = $props();

  const file = $derived(pick.source.file);
  const previews = $derived(
    Object.fromEntries(view.rows.map((row) => [row.prop, previewer({ current: () => row.current, show: (option) => onpreview(row.prop, option), write: (option) => onchoose(row.prop, option) })]))
  );
</script>

{#if view.rows.length}
  <section data-section="Component" data-testid="component-block">
    <header>
      <strong data-testid="component-name">{componentNameOf(file)}</strong>
      <button type="button" class="link" data-testid="component-file" title="Open {file}" onclick={() => toHost({ kind: ToHost.Open, at: pick.component ?? pick.source })}>{file.split('/').pop()}</button>
      {#if view.editAt}
        <button type="button" class="link edit" data-testid="edit-variant-styles" title="Open the variant definition" onclick={() => toHost({ kind: ToHost.Open, at: view.editAt! })}>Edit styles</button>
      {/if}
    </header>
    {#each view.rows as row (row.prop)}
      {@const layout = layoutOf(view.axes.find((a) => a.prop === row.prop)!)}
      {@const preview = previews[row.prop]}
      <div class="row" data-row={row.prop} title={row.lock ? LOCK_HINT[row.lock] : undefined}>
        <span class="label" title={row.prop}>{row.prop}</span>
        <div class="control">
          {#if layout.control === Control.Segmented}
            <div class="segmented" role="radiogroup" aria-label={row.prop} onpointerleave={preview.leave}>
              {#each layout.choices as choice (choice.value)}
                <button type="button" role="radio" aria-checked={row.current === choice.value} class:on={row.current === choice.value} class:default={choice.isDefault} disabled={row.lock !== null} data-option={choice.value} title={choice.isDefault ? `${choice.value} (default)` : choice.value} onpointerenter={() => preview.hover(choice.value)} onclick={() => preview.commit(choice.value)}>{choice.label}</button>
              {/each}
            </div>
          {:else}
            <VariantDropdown name={row.prop} choices={layout.choices} current={row.current} disabled={row.lock !== null} onhover={preview.hover} onleave={preview.leave} onchoose={preview.commit} />
          {/if}
        </div>
        {#if row.lock}<p class="hint" data-testid="variant-lock">{LOCK_HINT[row.lock]}</p>{/if}
      </div>
    {/each}
  </section>
{/if}

<style>
  section {
    --label-w: 72px;
    padding: 0 0 8px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 10px 12px 6px;
  }

  header strong {
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .link:hover {
    color: var(--ui-text);
    text-decoration: underline;
  }

  .edit {
    margin-left: auto;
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

  .segmented button:hover:not(.on):not(:disabled) {
    background: var(--ui-input-hover);
    color: var(--ui-text);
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

  .segmented button:disabled {
    opacity: 0.5;
    cursor: default;
  }
</style>
