<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import type { PageProblems } from './site-issues';

  type Props = { problems: PageProblems };

  let { problems }: Props = $props();

  const title = $derived(`${problems.count} ${problems.count === 1 ? 'problem' : 'problems'}${problems.changed ? ', changed since' : ''}`);
</script>

{#if problems.count > 0}
  <span class="badge" data-testid="issue-badge" data-severity={problems.worst} {title}>{problems.count}</span>
{:else if problems.checked}
  <span class="clean" data-testid="issue-clean" title={problems.changed ? 'No problems, changed since' : 'No problems'}><Check size="1em" strokeWidth={2} /></span>
{/if}

<style>
  .badge {
    display: inline-block;
    min-width: 1.5em;
    margin-left: 0.8em;
    padding: 0.1em 0.5em;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 0.7em;
    font-weight: 600;
    line-height: 1.25;
    text-align: center;
  }

  .badge[data-severity='error'] {
    background: color-mix(in srgb, var(--ui-danger, #e5484d) 20%, transparent);
    color: var(--ui-danger, #e5484d);
  }

  .badge[data-severity='warning'] {
    background: color-mix(in srgb, var(--ui-orange) 22%, transparent);
    color: var(--ui-orange);
  }

  .clean {
    display: inline-flex;
    align-items: center;
    margin-left: 0.8em;
    color: var(--ui-text-3);
    font-size: 0.8em;
  }
</style>
