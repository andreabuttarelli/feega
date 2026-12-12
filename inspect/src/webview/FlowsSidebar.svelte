<script lang="ts">
  import { ICON_SVG, LayerIcon } from './layer-icons';
  import type { LoadedFlow } from '../host/flow-record';
  import type { PageRow } from './pages';
  import { ItemKind, focusOfItem, pagesInOrder, sidebarItems, type SidebarItem } from './flows-sidebar';
  import IssueBadge from './IssueBadge.svelte';
  import ProblemsList from './ProblemsList.svelte';
  import { PageOrder, type Issue, type PageProblems } from './site-issues';
  import type { FlowsFocus } from './flows-focus';
  import { FlowMark, MARK_LABELS } from './flow-status';
  import './tree-rows.css';

  type Props = { flows: LoadedFlow[]; rows: PageRow[]; marks?: Record<string, FlowMark>; onfocus: (focus: FlowsFocus) => void; problems?: PageProblems[]; order?: PageOrder; fileOf?: (route: string) => string | null; onissue?: (page: PageProblems, issue: Issue) => void; onfix?: (prompt: string) => void; onorder?: (order: PageOrder) => void; onreset?: () => void };

  let { flows, rows, marks = {}, onfocus, problems = [], order = PageOrder.Canvas, fileOf = () => null, onissue = () => undefined, onfix = () => undefined, onorder = () => undefined, onreset = () => undefined }: Props = $props();

  const markOf = (item: SidebarItem): FlowMark => (item.kind === ItemKind.Flow ? (marks[item.id] ?? FlowMark.None) : FlowMark.None);

  const items = $derived(sidebarItems(flows, pagesInOrder(rows, problems, order)));
  const problemsOf = (item: SidebarItem) => (item.kind === ItemKind.Page ? problems.find((page) => page.route === item.id) : undefined);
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
  {#if problems.length > 0}<ProblemsList pages={problems} {order} {fileOf} {onissue} {onfix} {onorder} {onreset} />{/if}
  {#each items as item (`${item.kind}:${item.id}`)}
    {#if item.kind === ItemKind.Header}
      <h3 class="head" data-testid="flows-side-header">{item.label}</h3>
    {:else}
      <div class="tree-row page" role="treeitem" aria-selected="false" tabindex="0" title={`Show ${item.label}`} data-testid="flows-side-item" data-route={item.kind === ItemKind.Page ? item.id : undefined} data-slug={item.kind === ItemKind.Flow ? item.id : undefined} onclick={() => pick(item)} onkeydown={(e) => onkey(e, item)}>
        <span class="tree-twist"></span>
        <svg class="tree-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.833" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html ICON_SVG[ICONS[item.kind]]}</svg>
        <span class="tree-name">{item.label}</span>
        {#if problemsOf(item)}<span class="issues"><IssueBadge problems={problemsOf(item)!} /></span>{/if}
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

  .issues {
    margin-left: auto;
    font-size: var(--ui-text-sm);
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
