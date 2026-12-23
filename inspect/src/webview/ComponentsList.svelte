<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import ClipboardPlus from '@lucide/svelte/icons/clipboard-list';
  import CirclePlus from '@lucide/svelte/icons/circle-plus';
  import ImportButton from './ImportButton.svelte';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import { COMPONENT_DRAG } from './component-picker';
  import type { ComponentRow } from '../host/component-list';
  import ActionBanner from './ActionBanner.svelte';
  import { keyOfComponent } from './components';
  import { Listing, emptyText } from './components-load';
  import { NodeKind, buildTree, visibleNodes } from './components-tree';
  import { freshKeys } from './fresh-keys.svelte';
  import { ICON_SVG, LayerIcon } from './layer-icons';
  import './tree-rows.css';

  type Props = { onimport?: () => void; rows: ComponentRow[]; listing: Listing; closed: string[]; onopen: (row: ComponentRow) => void; onfolders: (closed: string[]) => void; oncanvas?: () => void; onboard?: (row: ComponentRow) => void; oncompare?: (row: ComponentRow) => void; oninsert?: (row: ComponentRow) => void };

  let { onimport, rows, listing, closed, onopen, onfolders, oncanvas, onboard, oncompare, oninsert }: Props = $props();

  const INDENT_PX = 12;

  let tree = $state<HTMLElement>();

  const collapsed = $derived(new Set(closed));
  const shown = $derived(visibleNodes(buildTree(rows), collapsed));
  const fresh = freshKeys(() => rows.map(keyOfComponent));

  const treeRows = () => [...(tree?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [])];
  const focusId = (id: string | null) => treeRows().find((el) => el.dataset.node === id)?.focus();
  const isOpen = (id: string) => !collapsed.has(id);
  const setOpen = (id: string, on: boolean) => onfolders(on ? closed.filter((c) => c !== id) : [...new Set([...closed, id])]);

  function onKey(e: KeyboardEvent, at: (typeof shown)[number]) {
    const { node } = at;
    const list = treeRows();
    const index = list.indexOf(e.currentTarget as HTMLElement);
    const folder = node.kind === NodeKind.Folder;
    const actions: Record<string, () => void> = {
      ArrowUp: () => list[index - 1]?.focus(),
      ArrowDown: () => list[index + 1]?.focus(),
      ArrowRight: () => (folder ? (isOpen(node.id) ? list[index + 1]?.focus() : setOpen(node.id, true)) : undefined),
      ArrowLeft: () => (folder && isOpen(node.id) ? setOpen(node.id, false) : focusId(at.parent)),
      Enter: () => (folder ? setOpen(node.id, !isOpen(node.id)) : onopen(node.row)),
      ' ': () => (folder ? setOpen(node.id, !isOpen(node.id)) : onopen(node.row))
    };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
  }
</script>

{#snippet glyph(icon: LayerIcon)}
  <svg class="tree-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.833" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html ICON_SVG[icon]}</svg>
{/snippet}

<div class="components" data-testid="components">
  {#if oncanvas}<ActionBanner testid="canvas-open-components" onopen={oncanvas} />{/if}
  <div class="head"><h3 class="title">Components</h3>{#if onimport}<ImportButton {onimport} />{/if}</div>

  {#if shown.length}
    <div role="tree" aria-label="Components" bind:this={tree}>
      {#each shown as at (at.node.id)}
        {@const node = at.node}
        {#if node.kind === NodeKind.Folder}
          <div
            class="tree-row"
            role="treeitem"
            aria-selected="false"
            aria-expanded={isOpen(node.id)}
            tabindex="0"
            style={`padding-left:${8 + at.depth * INDENT_PX}px`}
            data-node={node.id}
            data-testid="component-folder"
            data-folder={node.id}
            onclick={() => setOpen(node.id, !isOpen(node.id))}
            onkeydown={(e) => onKey(e, at)}
          >
            <button type="button" class="tree-twist" class:open={isOpen(node.id)} tabindex="-1" aria-label={isOpen(node.id) ? 'Collapse' : 'Expand'} onclick={(e) => (e.stopPropagation(), setOpen(node.id, !isOpen(node.id)))}><ChevronRight size={12} /></button>
            {@render glyph(LayerIcon.Folder)}
            <span class="tree-name">{node.label}</span>
          </div>
        {:else}
          <div
            class="tree-row component"
            class:fresh={fresh.has(node.id)}
            role="treeitem"
            aria-selected="false"
            tabindex="0"
            style={`padding-left:${8 + at.depth * INDENT_PX}px`}
            title={`Open ${node.row.name}`}
            data-node={node.id}
            data-testid="component-row"
            data-name={node.row.name}
            draggable="true"
            ondragstart={(e) => e.dataTransfer?.setData(COMPONENT_DRAG, JSON.stringify({ file: node.row.file, name: node.row.name }))}
            onclick={() => onopen(node.row)}
            onkeydown={(e) => onKey(e, at)}
          >
            <span class="tree-twist"></span>
            {@render glyph(LayerIcon.Component)}
            <span class="tree-name">{node.row.name}</span>
            {#if oninsert}<button type="button" class="board" data-testid="component-insert" title="Add to the selected element" aria-label={`Add ${node.row.name} to the page`} onclick={(e) => (e.stopPropagation(), oninsert(node.row))}><CirclePlus size={12} /></button>{/if}
            {#if onboard}<button type="button" class="board" data-testid="component-add-to-board" title="Add to board" aria-label={`Add ${node.row.name} to board`} onclick={(e) => (e.stopPropagation(), onboard(node.row))}><ClipboardPlus size={12} /></button>{/if}
            {#if oncompare}<button type="button" class="board" data-testid="component-compare" title="Compare with another version" aria-label={`Compare ${node.row.name} with another version`} onclick={(e) => (e.stopPropagation(), oncompare(node.row))}><Columns2 size={12} /></button>{/if}
            {#if node.row.uses > 0}<span class="uses" data-testid="component-uses" title={`Used in ${node.row.uses} ${node.row.uses === 1 ? 'file' : 'files'}`}>{node.row.uses}</span>{/if}
          </div>
        {/if}
      {/each}
    </div>
  {:else}
    <p class="empty" data-testid="components-empty">{emptyText(listing, rows.length > 0)}</p>
  {/if}
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 12px 8px 4px 12px;
  }

  .title {
    flex: 1;
    margin: 0;
    color: var(--ui-text);
    font-size: var(--ui-text-md);
    font-weight: 500;
  }

  .component {
    cursor: pointer;
  }

  .component.fresh {
    animation: flash 2.5s ease-out;
  }

  @keyframes flash {
    from {
      background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
    }
  }

  .board {
    display: none;
    margin-left: auto;
    padding: 0 4px;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .component:hover .board,
  .component:focus-within .board {
    display: inline-grid;
  }

  .board + .board {
    margin-left: 0;
  }

  .board + .uses {
    margin-left: 0;
  }

  .uses {
    margin-left: auto;
    padding: 0 6px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-variant-numeric: tabular-nums;
  }

  .empty {
    margin: 0;
    padding: 8px 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }
</style>
