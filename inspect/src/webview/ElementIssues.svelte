<script lang="ts">
  import { ACTION_LABEL, actionsOf, type ProblemAction } from './problem-actions';
  import { SOURCES, SOURCE_LABEL, type Origin, type Problem } from './problem-pins';
  import { Severity } from './site-issues';

  type Props = { items: Problem[]; ignored?: Problem[]; onact: (problem: Problem, action: ProblemAction) => void };

  let { items: live, ignored = [], onact }: Props = $props();

  let only = $state<Origin | null>(null);
  let showIgnored = $state(false);

  const items = $derived(showIgnored ? [...live, ...ignored] : live);

  const NAME: Record<Severity, string> = { [Severity.Error]: 'Error', [Severity.Warning]: 'Warning', [Severity.Info]: 'Note' };

  const present = $derived(SOURCES.filter((origin) => items.some((item) => item.origin === origin)));
  const shown = $derived(only === null ? items : items.filter((item) => item.origin === only));
  const countOf = (origin: Origin) => items.filter((item) => item.origin === origin).length;
</script>

<section class="issues" data-testid="element-issues">
  {#if present.length > 1}
    <div class="sources" role="group" aria-label="Source" data-testid="issue-sources">
      <button type="button" class="chip" class:on={only === null} aria-pressed={only === null} data-testid="issue-source-all" onclick={() => (only = null)}>All {items.length}</button>
      {#each present as origin (origin)}
        <button type="button" class="chip" class:on={only === origin} aria-pressed={only === origin} data-testid="issue-source" data-source={origin} onclick={() => (only = only === origin ? null : origin)}>{SOURCE_LABEL[origin]} {countOf(origin)}</button>
      {/each}
    </div>
  {/if}
  {#each shown as item (item.id)}
    <article class="issue" class:ignored={item.ignored} data-testid="element-issue" data-severity={item.severity} data-origin={item.origin}>
      <header><i class="dot"></i><b>{NAME[item.severity]}</b><span class="from">{item.from} · {item.label}</span></header>
      <p>{item.text}</p>
      <footer>
        <small>{item.src ?? 'Page'}</small>
        {#each actionsOf(item) as action (action)}
          <button type="button" data-testid={`element-issue-${action}`} onclick={() => onact(item, action)}>{ACTION_LABEL[action]}</button>
        {/each}
      </footer>
    </article>
  {:else}
    <p class="empty" data-testid="element-issues-empty">No problems on this element</p>
  {/each}
  {#if ignored.length}
    <button type="button" class="reveal" aria-pressed={showIgnored} data-testid="show-ignored" onclick={() => (showIgnored = !showIgnored)}>{showIgnored ? 'Hide' : 'Show'} ignored ({ignored.length})</button>
  {/if}
</section>

<style>
  .ignored {
    opacity: 0.6;
  }

  .reveal {
    align-self: flex-start;
    height: 22px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .issues {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    padding: var(--ui-space-3);
  }

  .sources {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .chip {
    height: 22px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .chip.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
  }

  .issue {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: var(--ui-space-2) var(--ui-space-3);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--ui-text-xs);
  }

  .dot {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  .issue[data-severity='info'] .dot {
    background: var(--ui-accent);
  }

  .issue[data-severity='error'] .dot {
    background: var(--ui-danger, #e5484d);
  }

  .from {
    color: var(--ui-text-3);
  }

  p {
    margin: 0;
  }

  footer {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  small {
    flex: 1;
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  footer button {
    flex: none;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  footer button:hover {
    background: var(--ui-input-hover);
  }

  .empty {
    padding: var(--ui-space-3);
    color: var(--ui-text-2);
  }
</style>
