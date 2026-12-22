<script lang="ts">
  import { BOARDS_DIR, type Item } from '../../../packages/boards/src/model';
  import type { ComponentSpec } from '../../../packages/boards/src/component';
  import { componentView, dropVariant, duplicateVariant, nameVariant, setProps, setWidth, suggest } from './board-component.svelte';
  import type { PropControl, PropValue } from './prop-controls';
  import { EMPTY_ENV, type PropEnv } from './prop-env';
  import { shownControls } from './prop-widgets';
  import PropRow from './PropRow.svelte';

  type Props = { board: string; item: Item; spec: ComponentSpec; controls: PropControl[] | null; env?: PropEnv; onopen: (file: string) => void };

  let { board, item, spec, controls, env = EMPTY_ENV, onopen }: Props = $props();

  const at = $derived(Math.min(componentView.variant ?? 0, spec.variants.length - 1));
  const variant = $derived(spec.variants[at]);
  const boardFile = $derived(`${BOARDS_DIR}/${board}/${item.source}`);
  const shown = $derived(shownControls(controls ?? []));

  function change(name: string, value: PropValue | undefined) {
    const { [name]: _gone, ...rest } = variant.props;
    setProps(board, item.id, at, value === undefined ? rest : { ...rest, [name]: value });
  }

  function width(e: Event) {
    const raw = (e.currentTarget as HTMLInputElement).value.trim();
    setWidth(board, item.id, raw === '' ? null : Number(raw) > 0 ? Number(raw) : null);
  }
</script>

<section data-testid="component-item-bar">
  <div class="head">
    <strong>{spec.export || 'Component'}</strong>
    <button type="button" class="link" data-testid="component-source" onclick={() => onopen(spec.file)}>{spec.file}</button>
  </div>
  <p class="note" data-testid="variant-scope" title="Variant props are saved in {boardFile}. Your app is not changed. Select an element inside to edit {spec.file}, which changes every variant.">Props change this board only</p>

  <div class="chips" role="tablist" aria-label="Variants">
    {#each spec.variants as one, index (index)}
      <button type="button" role="tab" class="chip" class:on={index === at} aria-selected={index === at} data-testid="variant-chip" onclick={() => (componentView.variant = index)}>{one.name}</button>
    {/each}
  </div>
  <div class="actions">
    <button type="button" data-testid="variant-add" onclick={() => duplicateVariant(board, item.id, at)}>Add variant</button>
    <button type="button" data-testid="variant-suggest" title="Build variants from the enums and booleans of the props" onclick={() => suggest(board, item.id)}>Suggest variants</button>
    <button type="button" data-testid="variant-remove" disabled={spec.variants.length <= 1} onclick={() => dropVariant(board, item.id, at)}>Remove</button>
  </div>

  <div class="field">
    <label for="variant-name">Name</label>
    <input id="variant-name" type="text" data-testid="variant-name" value={variant.name} onchange={(e) => nameVariant(board, item.id, at, e.currentTarget.value)} />
  </div>
  <div class="field">
    <label for="variant-width">Width</label>
    <input id="variant-width" type="text" inputmode="numeric" placeholder="auto" data-testid="variant-width" value={spec.width ?? ''} onchange={width} />
  </div>

  <h4>Props of {variant.name}</h4>
  {#each shown as control (control.name)}
    <PropRow {control} value={variant.props[control.name]} {env} edited={control.name in variant.props} onchange={(value) => change(control.name, value)} onreset={() => change(control.name, undefined)} />
  {:else}
    <p class="note" data-testid="variant-no-props">{controls === null ? 'The props appear once the component has rendered.' : 'This component declares no props.'}</p>
  {/each}
</section>

<style>
  section {
    --label-w: 72px;
    padding: 0 0 8px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px 12px 4px;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-align: left;
    cursor: pointer;
  }

  .link:hover {
    color: var(--ui-text);
    text-decoration: underline;
  }

  .note {
    margin: 0;
    padding: 0 12px 8px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .chips,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 0 12px 8px;
  }

  button.chip,
  .actions button {
    height: 22px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  button.chip.on {
    border-color: var(--ui-accent);
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .actions button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px 6px;
  }

  .field label {
    width: var(--label-w);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .field input {
    flex: 1;
    min-width: 0;
    height: 24px;
    padding: 0 6px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  h4 {
    margin: 4px 0;
    padding: 0 12px;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    font-weight: 500;
  }
</style>
