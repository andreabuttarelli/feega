<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Layers from '@lucide/svelte/icons/layers';
  import Plus from '@lucide/svelte/icons/plus';
  import Users from '@lucide/svelte/icons/users';
  import type { VariantsView } from '../host/page-variants';
  import { BASE_LABEL, activeRow, nextName } from './page-variant-menu';

  type Props = { view: VariantsView | null; saving: boolean; confirming: boolean; onuse: (id: string | null) => void; onnew: (name: string) => void; onapply: (id: string) => void; ondiscard: (id: string) => void; onshare: (id: string, shared: boolean) => void };

  let { view, saving = $bindable(), confirming = $bindable(), onuse, onnew, onapply, ondiscard, onshare }: Props = $props();

  const active = $derived(activeRow(view));

  function discard(id: string) {
    if (active?.shared) {
      confirming = true;
      return;
    }
    ondiscard(id);
  }
</script>

{#if view?.supported}
  <DropdownMenu.Sub>
    <DropdownMenu.SubTrigger class="dropdown-item" aria-label="Variants" data-testid="variant-switch">
      <Layers size={14} /><span class="name">Variants</span>{#if active}<span class="current" data-testid="variant-current">{active.name}</span>{/if}<ChevronRight size={12} />
    </DropdownMenu.SubTrigger>
    <DropdownMenu.Portal>
      <DropdownMenu.SubContent class="dropdown-menu variant-menu" sideOffset={4}>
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
      </DropdownMenu.SubContent>
    </DropdownMenu.Portal>
  </DropdownMenu.Sub>
{/if}

<style>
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

  .check {
    display: inline-grid;
    width: 12px;
  }

  .name {
    flex: 1;
  }

  .current {
    color: var(--ui-text-3);
  }
</style>
