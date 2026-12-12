<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Layers from '@lucide/svelte/icons/layers';
  import Plus from '@lucide/svelte/icons/plus';
  import Users from '@lucide/svelte/icons/users';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import type { VariantsView } from '../host/page-variants';
  import type { DynamicChoice, SharedChoice } from '../host/variant-choice';
  import { BASE_LABEL, activeRow, labelOf, nextName } from './page-variant-menu';
  import PageVariantSave from './PageVariantSave.svelte';

  type Props = { view: VariantsView | null; refused?: string | null; onuse: (id: string | null) => void; onnew: (name: string) => void; onapply: (id: string) => void; ondiscard: (id: string) => void; onshare: (id: string, shared: boolean) => void; onsave: (id: string, route: string, shared: SharedChoice, dynamic: DynamicChoice) => void };

  let { view, refused = null, onuse, onnew, onapply, ondiscard, onshare, onsave }: Props = $props();

  let saving = $state(false);

  const active = $derived(activeRow(view));

  let confirming = $state(false);

  function discard(id: string) {
    if (active?.shared) {
      confirming = true;
      return;
    }
    ondiscard(id);
  }

  function discardForEveryone(id: string) {
    confirming = false;
    ondiscard(id);
  }
</script>

{#if view?.supported}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class={active ? 'variant-pill editing' : 'variant-pill'} title="Design variants of this page" aria-label={`Design variant: ${labelOf(view)}`} data-testid="variant-switch">
      <Layers size={14} />{#if active}<span data-testid="variant-current">{active.name}</span><ChevronDown size={12} />{/if}
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="dropdown-menu variant-menu" sideOffset={4} align="end">
        <DropdownMenu.Item class="dropdown-item" onSelect={() => onuse(null)} data-testid="variant-item" data-variant="base">
          <span class="check">{#if !active}<Check size={12} />{/if}</span>{BASE_LABEL}
        </DropdownMenu.Item>
        {#each view.rows as row (row.id)}
          <div class="variant-row">
            <DropdownMenu.Item class="dropdown-item grow" onSelect={() => onuse(row.id)} data-testid="variant-item" data-variant={row.id}>
              <span class="check">{#if row.id === active?.id}<Check size={12} />{/if}</span>{row.name}{#if row.shared}<span class="team" title="Shared with the team" data-testid="variant-shared-icon"><Users size={12} /></span>{/if}
            </DropdownMenu.Item>
            <DropdownMenu.Item class="dropdown-item share" onSelect={() => onshare(row.id, !row.shared)} data-testid="variant-share" data-variant={row.id} aria-label={`${row.shared ? 'Stop sharing' : 'Share'} ${row.name} with the team`}>
              {#if row.shared}<Check size={12} />Shared{:else}Share with team{/if}
            </DropdownMenu.Item>
          </div>
        {/each}
        <DropdownMenu.Item class="dropdown-item" onSelect={() => onnew(nextName(view.rows))} data-testid="variant-new">
          <span class="check"><Plus size={12} /></span>New variant
        </DropdownMenu.Item>
        {#if active}
          <DropdownMenu.Separator class="variant-sep" />
          <DropdownMenu.Item class="dropdown-item" onSelect={() => onapply(active.id)} data-testid="variant-apply"><span class="check"></span>Apply to the real files</DropdownMenu.Item>
          <DropdownMenu.Item class="dropdown-item" onSelect={() => (saving = true)} data-testid="variant-save-page"><span class="check"></span>Save as new page…</DropdownMenu.Item>
          <DropdownMenu.Item class="dropdown-item" onSelect={() => discard(active.id)} data-testid="variant-discard"><span class="check"></span>Discard this variant</DropdownMenu.Item>
        {/if}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
{/if}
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
  :global(.variant-pill) {
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 4px;
    height: 22px;
    padding: 0 6px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-muted, var(--ui-text));
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  :global(.variant-pill.editing) {
    border-color: var(--ui-orange, var(--ui-accent));
    color: var(--ui-orange, var(--ui-accent));
  }

  :global(.variant-menu) {
    z-index: 20;
    min-width: 200px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  :global(.variant-menu .dropdown-item) {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    cursor: pointer;
    outline: none;
  }

  :global(.variant-menu .dropdown-item[data-highlighted]) {
    background: var(--ui-input);
  }

  :global(.variant-sep) {
    height: 1px;
    margin: 4px 0;
    background: var(--ui-divider);
  }

  :global(.variant-menu .variant-row) {
    display: flex;
    align-items: center;
  }

  :global(.variant-menu .dropdown-item.grow) {
    flex: 1;
  }

  :global(.variant-menu .dropdown-item.share) {
    flex: none;
    gap: 4px;
    color: var(--ui-text-3, var(--ui-text-2));
    font-size: var(--ui-text-xs);
  }

  .team {
    display: inline-flex;
    color: var(--ui-text-3, var(--ui-text-2));
  }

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

  .check {
    display: inline-grid;
    width: 12px;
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
