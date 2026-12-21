<script lang="ts">
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import FileText from '@lucide/svelte/icons/file-text';
  import Globe from '@lucide/svelte/icons/globe';
  import ImageIcon from '@lucide/svelte/icons/image';
  import Map from '@lucide/svelte/icons/map';
  import MoveRight from '@lucide/svelte/icons/move-right';
  import Plus from '@lucide/svelte/icons/plus';
  import StickyNote from '@lucide/svelte/icons/sticky-note';
  import Frame from '@lucide/svelte/icons/frame';
  import type { Component as Icon } from 'svelte';
  import PagesAndLayers from './PagesAndLayers.svelte';
  import { Component, boardOf, type BoardItem } from './boards-mock';
  import { boards, newBoard, openBoard, pickOnBoard } from './boards-state.svelte';
  import { DEFAULT_PAGES_SHARE } from './split';
  import './tree-rows.css';

  const ICONS: Record<Component, Icon> = {
    [Component.Note]: StickyNote,
    [Component.Doc]: FileText,
    [Component.Image]: ImageIcon,
    [Component.Sticky]: StickyNote,
    [Component.Arrow]: MoveRight,
    [Component.PageRef]: Globe,
    [Component.Graphic]: Frame
  };

  const nameOf = (item: BoardItem): string => {
    if (item.component === Component.Note || item.component === Component.Doc) {
      return item.title;
    }
    if (item.component === Component.PageRef) {
      return item.route;
    }

    return item.component === Component.Graphic ? item.headline : item.component;
  };

  let share = $state(DEFAULT_PAGES_SHARE);
  const open = $derived(boardOf(boards.list, boards.open));

  const show = (id: string | null) => (pickOnBoard(null), openBoard(id));
</script>

<PagesAndLayers {share} onshare={(next) => (share = next)}>
  {#snippet pages()}
    <div class="head">
      <h3 class="title">Boards</h3>
      <button type="button" class="plus" data-testid="board-new" aria-label="New board" title="New board" onclick={newBoard}><Plus size={15} /></button>
    </div>
    <div role="tree" aria-label="Boards" data-testid="boards-list">
      <button type="button" class="tree-row row" class:picked={boards.open === null} data-testid="board-map" onclick={() => show(null)}><Map size={14} class="tree-icon" /><span class="tree-name">App map</span></button>
      {#each boards.list as board (board.id)}
        <button type="button" class="tree-row row" class:picked={boards.open === board.id} data-testid="board-row" data-board={board.id} onclick={() => show(board.id)}><ClipboardList size={14} class="tree-icon" /><span class="tree-name">{board.title}</span></button>
      {/each}
    </div>
  {/snippet}
  {#snippet layersTree()}
    <div class="head"><h3 class="title">{open ? open.title : 'Items'}</h3></div>
    {#if open}
      <div role="tree" aria-label="Board items" data-testid="board-items">
        {#each open.items as item (item.id)}
          {@const Glyph = ICONS[item.component]}
          <button type="button" class="tree-row row" class:picked={boards.item === item.id} data-testid="board-item-row" data-item={item.id} onclick={() => openBoard(open.id, item.id)}><Glyph size={14} class="tree-icon" /><span class="tree-name">{nameOf(item)}</span><span class="kind">{item.component}</span></button>
        {/each}
      </div>
    {:else}
      <p class="hint">Open a board to see its items.</p>
    {/if}
  {/snippet}
</PagesAndLayers>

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

  .plus {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .plus:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .row {
    width: 100%;
    padding-left: 12px;
    border: 0;
    background: none;
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
  }

  .row:hover {
    background: var(--ui-input);
  }

  .row.picked {
    background: color-mix(in srgb, var(--ui-accent) 22%, transparent);
  }

  .kind {
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .hint {
    margin: 0;
    padding: 4px 12px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }
</style>
