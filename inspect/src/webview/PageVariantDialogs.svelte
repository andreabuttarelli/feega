<script lang="ts">
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import type { VariantsView } from '../host/page-variants';
  import type { DynamicChoice, SharedChoice } from '../host/variant-choice';
  import { activeRow } from './page-variant-menu';
  import PageVariantSave from './PageVariantSave.svelte';

  type Props = { view: VariantsView | null; refused?: string | null; saving: boolean; confirming: boolean; ondiscard: (id: string) => void; onsave: (id: string, route: string, shared: SharedChoice, dynamic: DynamicChoice) => void };

  let { view, refused = null, saving = $bindable(), confirming = $bindable(), ondiscard, onsave }: Props = $props();

  const active = $derived(activeRow(view));

  function discardForEveryone(id: string) {
    confirming = false;
    ondiscard(id);
  }
</script>

{#if saving && active}<PageVariantSave row={active} onsave={(id, route, shared, dynamic) => ((saving = false), onsave(id, route, shared, dynamic))} oncancel={() => (saving = false)} />{/if}
{#if confirming && active}
  <Dialog label="Discard for everyone?" testid="discard-shared-dialog" size={DialogSize.Small} onescape={() => (confirming = false)} onclose={() => (confirming = false)}>
    <h2>Discard for everyone?</h2>
    <p>{active.name} is shared with the team. Discarding deletes its folder, and the deletion shows in Git for everyone once you commit it.</p>
    <footer>
      <button type="button" class="cancel" data-testid="discard-shared-cancel" onclick={() => (confirming = false)}>Cancel</button>
      <button type="button" class="confirm" data-testid="discard-shared-confirm" onclick={() => discardForEveryone(active.id)}>Discard for everyone</button>
    </footer>
  </Dialog>
{/if}
{#if refused}<span class="variant-refused" role="alert" data-testid="variant-refused">{refused}</span>{/if}

<style>
  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  p {
    margin: 0;
    color: var(--ui-text-2, var(--ui-text));
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--ui-space-3);
  }

  footer button {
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

  .variant-refused {
    flex: none;
    max-width: 320px;
    overflow: hidden;
    color: var(--ui-danger, #d33);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
