<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { ProjectReport } from './project-report';
  import { fixPrompt } from './site-fix';
  import { RULES, type Issue, type PageProblems } from './site-issues';

  type Props = { report: ProjectReport; fixing?: number; onreview?: () => void; fileOf?: (route: string) => string | null; onissue: (page: PageProblems, issue: Issue) => void; onfix: (prompt: string) => void; onall: () => void; onclose: () => void };

  let { report, fixing = 0, onreview = () => undefined, fileOf = () => null, onissue, onfix, onall, onclose }: Props = $props();

  const pagesLabel = $derived(`${report.pages} ${report.pages === 1 ? 'page' : 'pages'}`);
</script>

<section class="report" data-testid="project-report" aria-label="Project report">
  <header>
    <strong>{report.total === 0 ? `No problems on ${pagesLabel}` : `${report.total} things to improve on ${pagesLabel}`}</strong>
    <button type="button" class="close" aria-label="Close" data-testid="report-close" onclick={onclose}><X size={14} /></button>
  </header>

  {#each report.top as { page, issue } (`${page.route}|${issue.kind}|${issue.message}|${issue.src}`)}
    <div class="item">
      <button type="button" class="what" data-testid="report-issue" onclick={() => onissue(page, issue)}>
        <span class="label">{RULES[issue.kind].label} <span class="route">{page.route}</span></span>
        <span class="why">{issue.message}</span>
      </button>
      <button type="button" class="fix" data-testid="report-fix" onclick={() => onfix(fixPrompt(page, fileOf(page.route), issue))}>Fix</button>
    </div>
  {/each}

  {#if fixing > 0}
    <button type="button" class="review" data-testid="report-review" onclick={onreview}>{fixing} {fixing === 1 ? 'fix' : 'fixes'} on the way. Review them</button>
  {/if}

  {#if report.total > report.top.length}
    <button type="button" class="all" onclick={onall}>See all {report.total}</button>
  {/if}
</section>

<style>
  .report {
    position: absolute;
    left: 12px;
    bottom: 12px;
    z-index: 20;
    width: 320px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    background: var(--ui-panel);
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
    font-size: 12px;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }

  .what {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    text-align: left;
    background: none;
    border: 0;
    padding: 0;
    color: inherit;
    cursor: pointer;
  }

  .label {
    font-weight: 600;
  }

  .route,
  .why {
    opacity: 0.7;
  }

  .why {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .review {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    border: 0;
    border-radius: var(--ui-radius-sm);
    padding: 6px 8px;
    cursor: pointer;
    text-align: left;
  }

  .fix,
  .all,
  .close {
    background: none;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    color: inherit;
    padding: 2px 8px;
    cursor: pointer;
  }

  .close {
    border: 0;
    padding: 2px;
  }
</style>
