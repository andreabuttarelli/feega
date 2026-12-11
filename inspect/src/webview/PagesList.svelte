<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Plus from '@lucide/svelte/icons/plus';
  import type { LibraryEntry } from '../messages';
  import ActionBanner from './ActionBanner.svelte';
  import { highlight } from './components-tree';
  import { freshKeys } from './fresh-keys.svelte';
  import { ICON_SVG, LayerIcon } from './layer-icons';
  import NewPage from './NewPage.svelte';
  import type { PageRow } from './pages';
  import { PAGE_ICON, buildPagesTree, kindOf, visiblePages, type VisiblePage } from './pages-tree';
  import SearchField from './SearchField.svelte';
  import './tree-rows.css';

  type Props = { rows: PageRow[]; items: LibraryEntry[]; open: string[]; onfolders: (open: string[]) => void; onopen: (route: string) => void; onlibrary: () => void; oncreate: (route: string, item: string | null) => void; oncanvas?: () => void };

  let { rows, items, open, onfolders, onopen, onlibrary, oncreate, oncanvas }: Props = $props();

  const INDENT_PX = 12;

  let creating = $state(false);
  let query = $state('');
  let tree = $state<HTMLElement>();

  const searching = $derived(query.trim() !== '');
  const opened = $derived(new Set(open));
  const shown = $derived(visiblePages(buildPagesTree(rows, query), opened, searching));
  const fresh = freshKeys(() => rows.map((row) => row.route));

  const firstPathOf = (row: PageRow) => (row.dynamic ? (row.examples[0]?.path ?? row.notFound?.path ?? row.route) : row.route);
  const isCurrent = (row: PageRow | null) => row !== null && (row.current || row.examples.some((example) => example.current) || row.notFound?.current === true);
  const isOpen = (id: string) => searching || opened.has(id);
  const setOpen = (id: string, on: boolean) => onfolders(on ? [...new Set([...open, id])] : open.filter((o) => o !== id));
  const treeRows = () => [...(tree?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [])];
  const focusId = (id: string | null) => treeRows().find((el) => el.dataset.node === id)?.focus();

  function activate({ node }: VisiblePage) {
    if (node.row) {
      onopen(firstPathOf(node.row));
      return;
    }
    setOpen(node.id, !isOpen(node.id));
  }

  function onKey(e: KeyboardEvent, at: VisiblePage) {
    const { node } = at;
    const list = treeRows();
    const index = list.indexOf(e.currentTarget as HTMLElement);
    const parent = node.children.length > 0;
    const actions: Record<string, () => void> = {
      ArrowUp: () => list[index - 1]?.focus(),
      ArrowDown: () => list[index + 1]?.focus(),
      ArrowRight: () => (parent ? (isOpen(node.id) ? list[index + 1]?.focus() : setOpen(node.id, true)) : undefined),
      ArrowLeft: () => (parent && isOpen(node.id) && !searching ? setOpen(node.id, false) : focusId(at.parent)),
      Enter: () => activate(at),
      ' ': () => activate(at)
    };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
  }

  function toggleNew() {
    creating = !creating;
    if (creating) {
      onlibrary();
    }
  }
</script>

{#snippet marked(text: string)}
  {@const part = highlight(text, query)}
  {part.before}{#if part.hit}<mark>{part.hit}</mark>{/if}{part.after}
{/snippet}

{#snippet glyph(icon: LayerIcon)}
  <svg class="tree-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.833" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html ICON_SVG[icon]}</svg>
{/snippet}

{#if oncanvas}<ActionBanner testid="canvas-open-pages" title="Open flows" onopen={oncanvas} />{/if}
<ActionBanner title="New page" testid="new-page" icon={Plus} onopen={toggleNew} />
{#if creating}<NewPage {items} {oncreate} ondone={() => (creating = false)} />{/if}
<div class="search"><SearchField label="Search pages" value={query} placeholder="Search pages" onsearch={(text) => (query = text)} /></div>

<div role="tree" aria-label="Pages" data-testid="pages" bind:this={tree}>
  {#each shown as at (at.node.id)}
    {@const node = at.node}
    {@const parent = node.children.length > 0}
    <div
      class="tree-row page"
      class:picked={isCurrent(node.row)}
      class:fresh={node.row !== null && fresh.has(node.row.route)}
      role="treeitem"
      aria-selected={isCurrent(node.row)}
      aria-current={isCurrent(node.row) ? 'page' : undefined}
      aria-expanded={parent ? isOpen(node.id) : undefined}
      tabindex="0"
      style={`padding-left:${8 + at.depth * INDENT_PX}px`}
      title={`Open ${node.row?.route ?? node.id}`}
      data-node={node.id}
      data-testid={node.row ? 'page-row' : 'page-folder'}
      data-route={node.row?.route}
      onclick={() => activate(at)}
      onkeydown={(e) => onKey(e, at)}
    >
      {#if parent}
        <button type="button" class="tree-twist" class:open={isOpen(node.id)} tabindex="-1" aria-label={isOpen(node.id) ? 'Collapse' : 'Expand'} onclick={(e) => (e.stopPropagation(), setOpen(node.id, !isOpen(node.id)))}><ChevronRight size={12} /></button>
      {:else}
        <span class="tree-twist"></span>
      {/if}
      {@render glyph(PAGE_ICON[kindOf(node)])}
      <span class="tree-name">{@render marked(node.label)}</span>
    </div>
  {:else}
    <p class="empty" data-testid="pages-empty">{rows.length ? 'No page matches.' : 'No pages found yet. Pages you visit in the preview appear here.'}</p>
  {/each}
</div>

<style>
  .search {
    display: flex;
    padding: 0 8px 4px;
  }

  .search :global(input) {
    flex: 1;
  }

  .page {
    cursor: pointer;
  }

  .page.fresh {
    animation: flash 2.5s ease-out;
  }

  @keyframes flash {
    from {
      background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
    }
  }

  mark {
    background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
    color: inherit;
    border-radius: var(--ui-radius-xs);
  }

  .empty {
    margin: 0;
    padding: 8px 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }
</style>
