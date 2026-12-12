<script lang="ts">
  import { ICON_SVG, LayerIcon } from './layer-icons';
  import type { LoadedFlow } from '../host/flow-record';
  import type { PageRow } from './pages';
  import { ItemKind, focusOfItem, sidebarItems, type SidebarItem } from './flows-sidebar';
  import type { FlowsFocus } from './flows-focus';
  import { FlowMark, MARK_LABELS } from './flow-status';
  import './tree-rows.css';

  type Props = { flows: LoadedFlow[]; rows: PageRow[]; marks?: Record<string, FlowMark>; onfocus: (focus: FlowsFocus) => void };

  let { flows, rows, marks = {}, onfocus }: Props = $props();

  const markOf = (item: SidebarItem): FlowMark => (item.kind === ItemKind.Flow ? (marks[item.id] ?? FlowMark.None) : FlowMark.None);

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
        {#if markOf(item) !== FlowMark.None}<span class="mark" data-testid="flows-side-mark" data-mark={markOf(item)}>{MARK_LABELS[markOf(item)]}</span>{/if}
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

  .mark {
    margin-left: auto;
    padding: 0 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .mark[data-mark='broken'] {
    background: color-mix(in srgb, var(--ui-danger, #e5484d) 18%, transparent);
    color: var(--ui-danger, #e5484d);
  }

  .mark[data-mark='recheck'] {
    background: color-mix(in srgb, var(--ui-orange) 18%, transparent);
    color: var(--ui-orange);
  }
</style>
