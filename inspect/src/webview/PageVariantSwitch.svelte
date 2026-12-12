<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Layers from '@lucide/svelte/icons/layers';
  import Plus from '@lucide/svelte/icons/plus';
  import type { VariantsView } from '../host/page-variants';
  import type { SharedChoice } from '../host/variant-choice';
  import { BASE_LABEL, activeRow, labelOf, nextName } from './page-variant-menu';
  import PageVariantSave from './PageVariantSave.svelte';

  type Props = { view: VariantsView | null; refused?: string | null; onuse: (id: string | null) => void; onnew: (name: string) => void; onapply: (id: string) => void; ondiscard: (id: string) => void; onsave: (id: string, route: string, shared: SharedChoice) => void };

  let { view, refused = null, onuse, onnew, onapply, ondiscard, onsave }: Props = $props();

  let saving = $state(false);

  const active = $derived(activeRow(view));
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
          <DropdownMenu.Item class="dropdown-item" onSelect={() => onuse(row.id)} data-testid="variant-item" data-variant={row.id}>
            <span class="check">{#if row.id === active?.id}<Check size={12} />{/if}</span>{row.name}
          </DropdownMenu.Item>
        {/each}
        <DropdownMenu.Item class="dropdown-item" onSelect={() => onnew(nextName(view.rows))} data-testid="variant-new">
          <span class="check"><Plus size={12} /></span>New variant
        </DropdownMenu.Item>
        {#if active}
          <DropdownMenu.Separator class="variant-sep" />
          <DropdownMenu.Item class="dropdown-item" onSelect={() => onapply(active.id)} data-testid="variant-apply"><span class="check"></span>Apply to the real files</DropdownMenu.Item>
          <DropdownMenu.Item class="dropdown-item" onSelect={() => (saving = true)} data-testid="variant-save-page"><span class="check"></span>Save as new page…</DropdownMenu.Item>
          <DropdownMenu.Item class="dropdown-item" onSelect={() => ondiscard(active.id)} data-testid="variant-discard"><span class="check"></span>Discard this variant</DropdownMenu.Item>
        {/if}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
{/if}
{#if saving && active}<PageVariantSave row={active} onsave={(id, route, shared) => ((saving = false), onsave(id, route, shared))} oncancel={() => (saving = false)} />{/if}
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
