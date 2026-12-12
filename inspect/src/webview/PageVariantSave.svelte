<script lang="ts">
  import { DynamicChoice, SharedChoice } from '../host/variant-choice';
  import type { VariantRow } from '../host/page-variants';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { dynamicPageRouteOf, pageRouteOf } from './page-variant-menu';

  type Props = { row: VariantRow; onsave: (id: string, route: string, shared: SharedChoice, dynamic: DynamicChoice) => void; oncancel: () => void };

  let { row, onsave, oncancel }: Props = $props();

  const isDynamic = row.page.params.length > 0;
  const defaultOf = (choice: DynamicChoice) => (isDynamic && choice === DynamicChoice.Route ? dynamicPageRouteOf(row.page.pattern, row.name) : pageRouteOf(row.routes[0] ?? '/', row.name));

  let dynamic = $state(DynamicChoice.Route);
  let route = $state(defaultOf(DynamicChoice.Route));
  let shared = $state(SharedChoice.Copy);

  function choose(choice: DynamicChoice) {
    dynamic = choice;
    route = defaultOf(choice);
  }

  function save(event: Event) {
    event.preventDefault();
    if (route.trim()) {
      onsave(row.id, route.trim(), shared, dynamic);
    }
  }
</script>

<Dialog label="Save as new page" testid="variant-page-dialog" size={DialogSize.Small} onescape={oncancel} onclose={oncancel}>
  <form onsubmit={save}>
    <h2>Save {row.name} as a new page</h2>
    <label>
      <span>Route</span>
      <input bind:value={route} spellcheck="false" data-testid="variant-page-route" />
    </label>
    {#if isDynamic}
      <fieldset data-testid="variant-page-dynamic">
        <legend>This page takes {row.page.params.length === 1 ? 'a param' : 'params'}: {row.page.params.join(', ')}</legend>
        <label><input type="radio" checked={dynamic === DynamicChoice.Route} onchange={() => choose(DynamicChoice.Route)} data-testid="variant-page-route-choice" />A new dynamic route with the same params</label>
        {#if row.page.value}
          <label><input type="radio" checked={dynamic === DynamicChoice.Value} onchange={() => choose(DynamicChoice.Value)} data-testid="variant-page-value" />A static page for {row.routes[0]}</label>
        {/if}
      </fieldset>
    {/if}
    {#if row.components > 0}
      <fieldset data-testid="variant-page-shared">
        <legend>This variant also changes {row.components === 1 ? 'a shared file' : `${row.components} shared files`}</legend>
        <label><input type="radio" bind:group={shared} value={SharedChoice.Copy} data-testid="variant-page-copy" />Copy changed components for this page</label>
        <label><input type="radio" bind:group={shared} value={SharedChoice.Everywhere} data-testid="variant-page-everywhere" />Apply component changes everywhere</label>
      </fieldset>
    {/if}
    <footer>
      <button type="button" class="cancel" data-testid="variant-page-cancel" onclick={oncancel}>Cancel</button>
      <button type="submit" class="confirm" data-testid="variant-page-save">Save page</button>
    </footer>
  </form>
</Dialog>

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    color: var(--ui-text-2, var(--ui-text));
  }

  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    margin: 0;
    padding: 0;
    border: 0;
  }

  fieldset label {
    flex-direction: row;
    align-items: center;
  }

  legend {
    padding: 0;
    margin-bottom: var(--ui-space-2);
  }

  input[type='radio'] {
    appearance: auto;
    flex: none;
    width: 14px;
    height: 14px;
    margin: 0;
    accent-color: var(--ui-text);
  }

  input:not([type='radio']) {
    height: 28px;
    padding: 0 var(--ui-space-3);
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--ui-space-3);
  }

  button {
    height: 30px;
    padding: 0 var(--ui-space-4);
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    cursor: pointer;
  }

  .cancel {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .confirm {
    background: var(--ui-text);
    color: var(--ui-panel);
    font-weight: 500;
  }
</style>
