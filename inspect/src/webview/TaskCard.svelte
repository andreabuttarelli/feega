<script lang="ts">
  import type { Source, TaskCard } from '../messages';

  let { task, text, onopen }: { task: TaskCard; text: string; onopen: (at: Source) => void } = $props();
</script>

<section class="task" data-testid="task-card" aria-label={task.title}>
  <h4 class="title" data-testid="task-card-title">{task.title}</h4>
  <ul class="rows">
    {#each task.rows as row, i (i)}
      <li data-testid="task-card-row">
        <span class="label">{row.label}</span>
        {#if row.at}
          {@const at = row.at}
          <button type="button" class="where" title="Open in editor" onclick={() => onopen(at)}>{row.where}</button>
        {:else}
          <span class="where">{row.where}</span>
        {/if}
      </li>
    {/each}
  </ul>
  {#if task.queued > 0}<p class="queued" data-testid="task-card-queued">{task.queued} more wait for the next run</p>{/if}
  <details class="instructions">
    <summary>Show instructions</summary>
    <p data-testid="task-card-instructions">{text}</p>
  </details>
</section>

<style>
  .task {
    align-self: stretch;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border: 1px dashed var(--ui-border, rgb(128 128 128 / 0.3));
    border-radius: var(--ui-radius-md);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .title {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
    color: var(--ui-text);
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .rows li {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }

  .where {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 0;
    border: none;
    background: none;
    color: var(--ui-text-3);
    font-family: var(--ui-mono, monospace);
    font-size: var(--ui-text-xs);
  }

  button.where {
    cursor: pointer;
    text-decoration: underline;
  }

  .queued,
  .instructions p {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .instructions summary {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .instructions p {
    margin-top: 4px;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
</style>
