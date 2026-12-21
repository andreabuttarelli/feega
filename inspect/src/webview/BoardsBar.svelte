<script lang="ts">
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import Map from '@lucide/svelte/icons/map';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash from '@lucide/svelte/icons/trash-2';
  import { Place } from '@feega/live-edit/move-node';
  import { BOARDS_DIR, type Item } from '../../../packages/boards/src/model';
  import type { LayerNode, Source } from '../messages';
  import LayersTree from './LayersTree.svelte';
  import PagesAndLayers from './PagesAndLayers.svelte';
  import { VIEWS } from './board-kinds';
  import { boardOf, boards, deleteBoard, duplicate, newBoard, openBoard, removeItems, renameBoard, reorder, revealItem, toggleFlag } from './boards-state.svelte';
  import { sourceText } from './page-bridge';
  import { DEFAULT_PAGES_SHARE } from './split';
  import './tree-rows.css';

  let share = $state(DEFAULT_PAGES_SHARE);
  let renaming = $state<string | null>(null);
  let armed = $state<string | null>(null);
  let menu = $state<{ x: number; y: number; id: string } | null>(null);
  let open = $state<Record<string, boolean>>({});
  const dragging = $state({ source: null as Source | null, name: '', component: false, parentFile: null as string | null, hint: null as { id: string; place: any } | null });

  const current = $derived(boardOf(boards.open));
  const sourceOf = (id: string, item: Item): Source => ({ file: `${BOARDS_DIR}/${id}/${item.source}`, line: 1, col: 1 });
  const nodes = $derived<LayerNode[]>(
    current
      ? [...current.items].reverse().map((item) => ({ name: VIEWS[item.kind].name(item), tag: VIEWS[item.kind].tag, display: 'block', direction: '', position: 'static', source: sourceOf(current.id, item), component: false, count: 1, instance: 0, children: [] }))
      : []
  );
  const idOfSource = (source: Source): string | null => current?.items.find((item) => sourceText(sourceOf(current.id, item)) === sourceText(source))?.id ?? null;
  const selectedKeys = $derived(new Set(current ? current.items.filter((item) => boards.selected.includes(item.id)).map((item) => sourceText(sourceOf(current.id, item))) : []));
  const hiddenKeys = $derived(new Set(current ? current.items.filter((item) => boards.hidden.includes(item.id)).map((item) => sourceText(sourceOf(current.id, item))) : []));
  const lockedKeys = $derived(new Set(current ? current.items.filter((item) => boards.locked.includes(item.id)).map((item) => sourceText(sourceOf(current.id, item))) : []));

  const show = (id: string | null) => openBoard(id);

  function select(source: Source, _instance: number, e?: MouseEvent) {
    const id = idOfSource(source);
    if (!id) {
      return;
    }
    const additive = Boolean(e?.shiftKey || e?.metaKey || e?.ctrlKey);
    boards.selected = additive ? (boards.selected.includes(id) ? boards.selected.filter((one) => one !== id) : [...boards.selected, id]) : [id];
    additive || revealItem(id);
  }

  function move(from: Source, to: Source, place: Place) {
    const a = idOfSource(from);
    const b = idOfSource(to);
    if (!current || !a || !b || a === b) {
      return;
    }
    const ids = current.items.map((item) => item.id).filter((id) => id !== a);
    const at = ids.indexOf(b);
    ids.splice(place === Place.Before ? at + 1 : at, 0, a);
    reorder(current.id, ids);
  }

  const toggle = (flag: 'hidden' | 'locked', source: Source) => {
    const id = idOfSource(source);
    id && toggleFlag(flag, id);
  };

  function context(source: Source, _instance: number, at: { x: number; y: number }) {
    const id = idOfSource(source);
    if (id) {
      boards.selected.includes(id) || (boards.selected = [id]);
      menu = { ...at, id };
    }
  }

  const act = (run: () => void) => (run(), (menu = null));
  const noop = () => undefined;

  function rename(e: Event, id: string) {
    renameBoard(id, (e.currentTarget as HTMLInputElement).value);
    renaming = null;
  }

  function drop(id: string) {
    if (armed !== id) {
      armed = id;
      return;
    }
    armed = null;
    deleteBoard(id);
  }
</script>

<svelte:window onclick={() => (menu = null)} />

<PagesAndLayers {share} onshare={(next) => (share = next)}>
  {#snippet pages()}
    <div class="head">
      <h3 class="title">Boards</h3>
      <button type="button" class="plus" data-testid="board-new" aria-label="New board" title="New board" onclick={() => void newBoard()}><Plus size={15} /></button>
    </div>
    <div role="tree" aria-label="Boards" data-testid="boards-list">
      <button type="button" class="tree-row row" class:picked={boards.open === null} data-testid="board-map" onclick={() => show(null)}><Map size={14} class="tree-icon" /><span class="tree-name">App map</span></button>
      {#each boards.list as board (board.id)}
        <div class="line">
          {#if renaming === board.id}
            <input class="rename" value={board.title} aria-label="Board name" data-testid="board-rename" onblur={(e) => rename(e, board.id)} onkeydown={(e) => (e.key === 'Enter' || e.key === 'Escape') && e.currentTarget.blur()} />
          {:else}
            <button type="button" class="tree-row row" class:picked={boards.open === board.id} data-testid="board-row" data-board={board.id} onclick={() => show(board.id)} ondblclick={() => (renaming = board.id)}><ClipboardList size={14} class="tree-icon" /><span class="tree-name">{board.title}</span></button>
            <button type="button" class="drop" class:armed={armed === board.id} data-testid="board-delete" aria-label={armed === board.id ? 'Confirm delete' : 'Delete board'} title={armed === board.id ? 'Click again to delete' : 'Delete board'} onclick={() => drop(board.id)} onblur={() => (armed = null)}>{#if armed === board.id}Delete?{:else}<Trash size={12} />{/if}</button>
          {/if}
        </div>
      {/each}
    </div>
  {/snippet}
  {#snippet layersTree()}
    <div class="head"><h3 class="title">{current ? current.title : 'Layers'}</h3></div>
    {#if current}
      <div role="tree" aria-label="Board items" data-testid="board-items">
        <LayersTree {nodes} picked={null} selected={selectedKeys} {open} onselect={select} onhover={(source) => (boards.hover = source ? idOfSource(source) : null)} onopen={noop} onmove={move} onusage={noop} {dragging} hidden={hiddenKeys} locked={lockedKeys} ontoggle={toggle} oncontext={context} onadd={noop} onfocus={noop} ondelete={(source) => current && removeItems(current.id, [idOfSource(source) ?? ''])} />
      </div>
    {:else}
      <p class="hint">Open a board to see its items.</p>
    {/if}
  {/snippet}
</PagesAndLayers>

{#if menu && current}
  <div class="menu" role="menu" style={`left:${menu.x}px;top:${menu.y}px`} data-testid="board-menu">
    <button type="button" role="menuitem" onclick={() => act(() => duplicate(current.id, boards.selected))}>Duplicate</button>
    <button type="button" role="menuitem" onclick={() => act(() => reorder(current.id, [...boards.selected, ...current.items.map((i) => i.id).filter((i) => !boards.selected.includes(i))].reverse()))}>Send to back</button>
    <button type="button" role="menuitem" onclick={() => act(() => reorder(current.id, [...current.items.map((i) => i.id).filter((i) => !boards.selected.includes(i)), ...boards.selected]))}>Bring to front</button>
    <button type="button" role="menuitem" onclick={() => act(() => removeItems(current.id, boards.selected))}>Delete</button>
  </div>
{/if}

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

  .line {
    display: flex;
    align-items: center;
  }

  .line .row {
    flex: 1;
    min-width: 0;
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

  .drop {
    display: none;
    flex: none;
    place-items: center;
    height: 20px;
    margin-right: 6px;
    padding: 0 4px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .line:hover .drop,
  .drop.armed {
    display: grid;
  }

  .drop.armed {
    background: var(--ui-orange);
    color: #fff;
  }

  .rename {
    flex: 1;
    min-width: 0;
    margin: 0 8px 0 12px;
    padding: 2px 6px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .hint {
    margin: 0;
    padding: 4px 12px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }

  .menu {
    position: fixed;
    z-index: 50;
    display: flex;
    flex-direction: column;
    min-width: 140px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent), 0 8px 24px color-mix(in srgb, #000 18%, transparent);
  }

  .menu button {
    padding: 5px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .menu button:hover {
    background: var(--ui-input);
  }
</style>
