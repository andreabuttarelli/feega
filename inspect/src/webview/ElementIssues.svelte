<script lang="ts">
  import type { Problem } from './problem-pins';
  import { Severity } from './site-issues';

  type Props = { items: Problem[]; onfix: (item: Problem) => void; onapply: (item: Problem) => void };

  let { items, onfix, onapply }: Props = $props();

  const NAME: Record<Severity, string> = { [Severity.Error]: 'Error', [Severity.Warning]: 'Warning', [Severity.Info]: 'Note' };
</script>

<section class="issues" data-testid="element-issues">
  {#each items as item (item.id)}
    <article class="issue" data-testid="element-issue" data-severity={item.severity} data-origin={item.origin}>
      <header><i class="dot"></i><b>{NAME[item.severity]}</b><span class="from">{item.from} · {item.label}</span></header>
      <p>{item.text}</p>
      <footer>
        <small>{item.src ?? 'Page'}</small>
        {#if item.copy?.fixed}<button type="button" data-testid="element-issue-apply" onclick={() => onapply(item)}>Fix text</button>{/if}
        <button type="button" data-testid="element-issue-fix" onclick={() => onfix(item)}>Ask agent to fix</button>
      </footer>
    </article>
  {:else}
    <p class="empty" data-testid="element-issues-empty">No problems on this element</p>
  {/each}
</section>

<style>
  .issues {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    padding: var(--ui-space-3);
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
  }

  small {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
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

  button:hover {
    background: var(--ui-input-hover);
  }

  .empty {
    padding: var(--ui-space-3);
    color: var(--ui-text-2);
  }
</style>
