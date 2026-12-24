<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import type { LibraryEntry } from '../messages';
  import { highlight } from './components-tree';
  import { freshKeys } from './fresh-keys.svelte';
  import { ICON_SVG, LayerIcon } from './layer-icons';
  import NewPage from './NewPage.svelte';
  import NewPageCta from './NewPageCta.svelte';
  import ImportButton from './ImportButton.svelte';
  import IssueBadge from './IssueBadge.svelte';
  import type { PageRow } from './pages';
  import type { Nav } from '../host/nav/nav-spec';
  import { pageSections } from '../host/nav/nav-ops';
  import type { PageProblems } from './site-issues';
  import { PAGE_ICON, buildPagesTree, kindOf, visiblePages, type VisiblePage } from './pages-tree';
  import './tree-rows.css';

  type Props = { onimport?: () => void; rows: PageRow[]; items: LibraryEntry[]; open: string[]; onfolders: (open: string[]) => void; onopen: (route: string) => void; onlibrary: () => void; onweb: () => void; oncreate: (route: string, item: string | null) => unknown; problems?: PageProblems[]; onissue?: (page: PageProblems) => void; onwarm?: (route: string | null) => void; pagesNav?: Nav['pages'] };

  let { onimport, rows, items, open, onfolders, onopen, onlibrary, onweb, oncreate, problems = [], onissue = () => undefined, onwarm = () => undefined, pagesNav = { order: [], groups: [] } }: Props = $props();

  const INDENT_PX = 12;

  let creating = $state(false);
  let onlyProblems = $state(false);
  let query = $state('');
  let tree = $state<HTMLElement>();

  const searching = $derived(query.trim() !== '');
  const opened = $derived(new Set(open));
  const problemsOf = (route: string) => problems.find((page) => page.route === route && page.count > 0);
  const listed = $derived(onlyProblems ? rows.filter((row) => problemsOf(row.route)) : rows);
  const sections = $derived(
    pageSections(listed, (row) => row.route, pagesNav)
      .map((section) => ({ title: section.title, shown: visiblePages(buildPagesTree(section.pages, query, section.title === null ? pagesNav.order : section.pages.map((row) => row.route)), opened, searching) }))
      .filter((section) => section.shown.length > 0)
  );
  const withProblems = $derived(problems.filter((page) => page.count > 0).length);
  const fresh = freshKeys(() => rows.map((row) => row.route));

  const hasNoExample = (row: PageRow | null) => row !== null && row.dynamic && row.examples.length === 0;
  const isCurrent = (row: PageRow | null) => row !== null && (row.current || row.examples.some((example) => example.current) || row.notFound?.current === true);
  const isOpen = (id: string) => searching || opened.has(id);
  const setOpen = (id: string, on: boolean) => onfolders(on ? [...new Set([...open, id])] : open.filter((o) => o !== id));
  const treeRows = () => [...(tree?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [])];
  const focusId = (id: string | null) => treeRows().find((el) => el.dataset.node === id)?.focus();

  function activate({ node }: VisiblePage) {
    if (hasNoExample(node.row)) {
      return;
    }
    if (node.row) {
      onopen(node.row.route);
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

<div class="search">
  <h3 class="title">Pages</h3>
  {#if onimport}<ImportButton {onimport} />{/if}
  <NewPageCta onblank={toggleNew} {onweb} />
</div>
{#if withProblems > 0 || onlyProblems}<button type="button" class="filter" class:on={onlyProblems} aria-pressed={onlyProblems} data-testid="pages-problems-filter" onclick={() => (onlyProblems = !onlyProblems)}>With problems · {withProblems}</button>{/if}
{#if creating}<NewPage {items} {oncreate} ondone={() => (creating = false)} />{/if}

<div role="tree" aria-label="Pages" data-testid="pages" bind:this={tree}>
  {#each sections as section (section.title ?? '')}
  {#if section.title !== null}<div class="group-head" data-testid="page-group">{section.title}</div>{/if}
  {#each section.shown as at (at.node.id)}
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
      onmouseenter={() => onwarm(node.row && !node.row.dynamic ? node.row.route : null)}
      onkeydown={(e) => onKey(e, at)}
    >
      {#if parent}
        <button type="button" class="tree-twist" class:open={isOpen(node.id)} tabindex="-1" aria-label={isOpen(node.id) ? 'Collapse' : 'Expand'} onclick={(e) => (e.stopPropagation(), setOpen(node.id, !isOpen(node.id)))}><ChevronRight size={12} /></button>
      {:else}
        <span class="tree-twist"></span>
      {/if}
      {@render glyph(PAGE_ICON[kindOf(node)])}
      <span class="tree-name">{@render marked(node.label)}</span>
      {#if hasNoExample(node.row)}<span class="no-example" data-testid={node.row?.finding ? 'finding-example' : 'no-example'}>{node.row?.finding ? 'finding example…' : 'no example'}</span>{/if}
      {#if node.row && problemsOf(node.row.route)}<button type="button" class="issues" tabindex="-1" onclick={(e) => (e.stopPropagation(), onissue(problemsOf(node.row!.route)!))}><IssueBadge problems={problemsOf(node.row.route)!} /></button>{/if}
    </div>
  {/each}
  {/each}
  {#if sections.length === 0}
    <p class="empty" data-testid="pages-empty">{rows.length ? (onlyProblems && query.trim() === '' ? 'No page has problems.' : 'No page matches.') : 'No pages found yet. Pages you visit in the preview appear here.'}</p>
  {/if}
</div>

<style>
  .group-head {
    padding: 10px 12px 2px;
    color: var(--ui-text-3);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .search {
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

  .page {
    cursor: pointer;
  }

  .page.picked {
    background: var(--ui-input);
  }

  .filter {
    margin: 0 8px 4px;
    padding: 2px 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .filter.on {
    background: var(--ui-text);
    color: var(--ui-panel);
  }

  .issues {
    margin-left: auto;
    padding: 0;
    border: 0;
    background: none;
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

  .no-example {
    margin-left: auto;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    opacity: 0.7;
  }

  .empty {
    margin: 0;
    padding: 8px 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }
</style>
