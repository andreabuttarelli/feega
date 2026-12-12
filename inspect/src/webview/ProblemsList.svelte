<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import IssueBadge from './IssueBadge.svelte';
  import { fixPrompt } from './site-fix';
  import { PageOrder, RULES, sortByProblems, type Issue, type PageProblems } from './site-issues';
  import './tree-rows.css';

  type Props = { pages: PageProblems[]; order: PageOrder; fileOf: (route: string) => string | null; onissue: (page: PageProblems, issue: Issue) => void; onfix: (prompt: string) => void; onorder: (order: PageOrder) => void; onreset?: () => void };

  let { pages, order, fileOf, onissue, onfix, onorder, onreset = () => undefined }: Props = $props();

  let open = $state<string[]>([]);

  const broken = $derived(sortByProblems(pages.filter((page) => page.count > 0)));
  const checked = $derived(pages.filter((page) => page.checked).length);
  const total = $derived(broken.reduce((sum, page) => sum + page.count, 0));
  const NEXT_ORDER: Record<PageOrder, PageOrder> = { [PageOrder.Canvas]: PageOrder.Problems, [PageOrder.Problems]: PageOrder.Canvas };

  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

  const summary = $derived.by(() => {
    if (checked < pages.length) {
      return `Checking pages: ${checked} of ${pages.length}`;
    }

    return total === 0 ? `No problems on ${plural(pages.length, 'page')}` : `${plural(total, 'problem')} on ${plural(broken.length, 'page')}`;
  });

  const toggle = (route: string) => (open = open.includes(route) ? open.filter((one) => one !== route) : [...open, route]);

  function onkey(e: KeyboardEvent, route: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle(route);
    }
  }
</script>

<section class="problems" data-testid="problems" aria-label="Problems">
  <div class="top">
    <h3 class="head">Problems</h3>
    <button type="button" class="sort" class:on={order === PageOrder.Problems} aria-pressed={order === PageOrder.Problems} title="Sort the pages by problems" data-testid="problems-sort" onclick={() => onorder(NEXT_ORDER[order])}>Sort pages</button>
    <button type="button" class="sort" title="Put every frame back in its automatic place" data-testid="problems-reset-layout" onclick={onreset}>Reset layout</button>
  </div>
  <p class="summary" data-testid="problems-summary">{summary}</p>
  {#each broken as page (page.route)}
    <div class="tree-row page" role="treeitem" aria-selected="false" aria-expanded={open.includes(page.route)} tabindex="0" data-testid="problem-page" data-route={page.route} onclick={() => toggle(page.route)} onkeydown={(e) => onkey(e, page.route)}>
      <span class="tree-twist" class:open={open.includes(page.route)}><ChevronRight size={12} strokeWidth={1.5} /></span>
      <span class="tree-name">{page.route}</span>
      {#if page.changed}<span class="changed" data-testid="problem-changed">changed</span>{/if}
      <span class="count"><IssueBadge problems={page} /></span>
    </div>
    {#if open.includes(page.route)}
      {#each page.issues as issue (`${issue.kind}|${issue.message}|${issue.src}`)}
        <div class="issue" data-testid="problem-issue" data-severity={issue.severity}>
          <button type="button" class="what" title={RULES[issue.kind].label} data-testid="problem-open" onclick={() => onissue(page, issue)}>
            <span class="message">{issue.message}</span>
            {#if issue.src}<span class="where">{issue.src}</span>{/if}
            {#if issue.count > 1}<span class="times">×{issue.count}</span>{/if}
          </button>
          <button type="button" class="fix" title="Write a prompt for the agent. Nothing is sent." data-testid="problem-fix" onclick={() => onfix(fixPrompt(page, fileOf(page.route), issue))}>Fix with agent</button>
        </div>
      {/each}
    {/if}
  {/each}
</section>

<style>
  .problems {
    padding-bottom: 4px;
    border-bottom: 1px solid var(--ui-border, color-mix(in srgb, var(--ui-text) 12%, transparent));
  }

  .top {
    display: flex;
    gap: 4px;
    align-items: center;
    justify-content: space-between;
    padding-right: 8px;
  }

  .head {
    margin: 0;
    padding: 8px 12px 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  .sort {
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .sort:hover {
    background: var(--ui-input);
  }

  .sort.on {
    background: color-mix(in srgb, var(--ui-accent) 20%, transparent);
    color: var(--ui-accent-text, var(--ui-accent));
  }

  .summary {
    margin: 0;
    padding: 0 12px 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .page {
    cursor: pointer;
  }

  .count {
    margin-left: auto;
    font-size: var(--ui-text-sm);
  }

  .changed {
    margin-left: 6px;
    padding: 0 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .issue {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 4px 8px 6px 30px;
    border-left: 2px solid transparent;
  }

  .issue[data-severity='error'] {
    border-left-color: var(--ui-danger, #e5484d);
  }

  .issue[data-severity='warning'] {
    border-left-color: var(--ui-orange);
  }

  .what {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .what:hover .message {
    text-decoration: underline;
  }

  .where,
  .times {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .fix {
    align-self: flex-start;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .fix:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }
</style>
