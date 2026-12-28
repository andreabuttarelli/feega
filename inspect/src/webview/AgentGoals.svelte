<script lang="ts">
  import { GoalOp, GOAL_MAX_CHARS, TERM_LABELS, Term, type Goal } from '../goals/goals';
  import { ToHost, type HostMessage } from '../messages';

  type Props = { goals: Goal[]; refused: string; tohost: (message: HostMessage) => void };

  let { goals, refused, tohost }: Props = $props();

  let drafts = $state<Record<Term, string>>({ [Term.Short]: '', [Term.Long]: '' });

  const add = (event: SubmitEvent, term: Term) => {
    event.preventDefault();
    if (!drafts[term].trim()) {
      return;
    }
    tohost({ kind: ToHost.GoalsChange, change: { op: GoalOp.Add, term, text: drafts[term] } });
    drafts[term] = '';
  };

  const rename = (goal: Goal, text: string) => {
    if (text.trim() && text !== goal.text) {
      tohost({ kind: ToHost.GoalsChange, change: { op: GoalOp.Change, id: goal.id, text } });
    }
  };

  const close = (id: string) => tohost({ kind: ToHost.GoalsChange, change: { op: GoalOp.Close, id } });

  $effect(() => tohost({ kind: ToHost.GoalsList }));
</script>

<div class="goals" data-testid="agent-goals">
  <span class="caption">Project goals</span>
  {#each Object.values(Term) as term (term)}
    <span class="caption" id="goals-{term}">{TERM_LABELS[term]}</span>
    <div class="list" role="list" aria-labelledby="goals-{term}">
      {#each goals.filter((goal) => goal.term === term) as goal (goal.id)}
        <div class="card" role="listitem" data-testid="goal-row">
          <div class="row">
            <input class="text" value={goal.text} maxlength={GOAL_MAX_CHARS} aria-label="Goal" onchange={(event) => rename(goal, event.currentTarget.value)} />
            <button type="button" data-testid="goal-close" aria-label="Close {goal.text}" onclick={() => close(goal.id)}>Close</button>
          </div>
          {#if goal.apps.length || goal.view || goal.routine}
            <div class="row meta">
              {#each goal.apps as app (app)}
                <button type="button" data-testid="goal-app" onclick={() => tohost({ kind: ToHost.AppsConnect, toolkit: app })}>Connect {app}</button>
              {/each}
              {#if goal.view}<span>View: {goal.view}</span>{/if}
              {#if goal.routine}<span>Routine: {goal.routine}</span>{/if}
            </div>
          {/if}
        </div>
      {/each}
    </div>
    <form class="row" onsubmit={(event) => add(event, term)}>
      <input class="text add" bind:value={drafts[term]} maxlength={GOAL_MAX_CHARS} placeholder="Add a goal" aria-label="Add a {TERM_LABELS[term].toLowerCase()} goal" data-testid="goal-add-{term}" />
      <button type="submit" disabled={!drafts[term].trim()}>Add</button>
    </form>
  {/each}
  {#if refused}<p class="caption" role="alert">{refused}</p>{/if}
</div>

<style>
  .goals,
  .list,
  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .goals {
    gap: 8px;
  }

  .caption,
  .meta {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .card {
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .text {
    flex: 1;
    min-width: 0;
    height: var(--ui-hit, 28px);
    padding: 0 4px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .text.add {
    border-color: var(--ui-field-border);
  }

  button {
    flex: none;
    height: var(--ui-hit, 28px);
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  button:hover:enabled {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }
</style>
