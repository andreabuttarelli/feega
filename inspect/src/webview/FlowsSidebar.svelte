<script lang="ts">
  import { ICON_SVG, LayerIcon } from './layer-icons';
  import type { LoadedFlow } from '../host/flow-record';
  import type { PageRow } from './pages';
  import { ItemKind, focusOfItem, sidebarItems, type SidebarItem } from './flows-sidebar';
  import type { FlowsFocus } from './flows-focus';
  import './tree-rows.css';

  type Props = { flows: LoadedFlow[]; rows: PageRow[]; onfocus: (focus: FlowsFocus) => void };

  let { flows, rows, onfocus }: Props = $props();

  const items = $derived(sidebarItems(flows, rows));
  const ICONS = { [ItemKind.Flow]: LayerIcon.Folder, [ItemKind.Page]: LayerIcon.Page };

  function pick(item: SidebarItem) {
    const focus = focusOfItem(item);
    if (focus) {
      onfocus(focus);
    }
  }

  function onkey(e: KeyboardEvent, item: SidebarItem) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick(item);
    }
  }
</script>

<div class="flows-side" role="tree" aria-label="Flows and pages" data-testid="flows-side">
  {#each items as item (`${item.kind}:${item.id}`)}
    {#if item.kind === ItemKind.Header}
      <h3 class="head" data-testid="flows-side-header">{item.label}</h3>
    {:else}
      <div class="tree-row page" role="treeitem" aria-selected="false" tabindex="0" title={`Show ${item.label}`} data-testid="flows-side-item" data-route={item.kind === ItemKind.Page ? item.id : undefined} data-slug={item.kind === ItemKind.Flow ? item.id : undefined} onclick={() => pick(item)} onkeydown={(e) => onkey(e, item)}>
        <span class="tree-twist"></span>
        <svg class="tree-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.833" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html ICON_SVG[ICONS[item.kind]]}</svg>
        <span class="tree-name">{item.label}</span>
      </div>
    {/if}
  {/each}
</div>

<style>
  .flows-side {
    height: 100%;
    overflow-y: auto;
    padding: 8px 0;
  }

  .head {
    margin: 0;
    padding: 8px 12px 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  .page {
    cursor: pointer;
  }
</style>
