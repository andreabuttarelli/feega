<script lang="ts">
  import Blocks from '@lucide/svelte/icons/blocks';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import CloseButton from './CloseButton.svelte';
  import { GoalOp, GOALS_MAX, GOAL_MAX_CHARS, TERM_LABELS, Term, type Goal } from '../goals/goals';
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
    if (goals.length < GOALS_MAX) {
      drafts[term] = '';
    }
  };

  const rename = (goal: Goal, input: HTMLInputElement) => {
    if (!input.value.trim()) {
      input.value = goal.text;
      return;
    }
    if (input.value !== goal.text) {
      tohost({ kind: ToHost.GoalsChange, change: { op: GoalOp.Change, id: goal.id, text: input.value } });
    }
  };

  const close = (id: string) => tohost({ kind: ToHost.GoalsChange, change: { op: GoalOp.Close, id } });

  $effect(() => tohost({ kind: ToHost.GoalsList }));
</script>

<div class="goals" data-testid="agent-goals">
  <span class="fm-head">Project goals</span>
  {#each Object.values(Term) as term (term)}
    <p class="fm-sub" id="goals-{term}">{TERM_LABELS[term]}</p>
    <div class="list" role="list" aria-labelledby="goals-{term}">
      {#each goals.filter((goal) => goal.term === term) as goal (goal.id)}
        <div class="fm-group" role="listitem" data-testid="goal-row">
          <div class="fm-row">
            <input class="fm-name" value={goal.text} maxlength={GOAL_MAX_CHARS} aria-label="Goal" onchange={(event) => rename(goal, event.currentTarget)} />
            <span data-testid="goal-close"><CloseButton label="Close {goal.text}" onclose={() => close(goal.id)} /></span>
          </div>
          {#if goal.apps.length || goal.view || goal.routine}
            <div class="under">
              {#each goal.apps as app (app)}
                <button type="button" class="fm-row" data-testid="goal-app" onclick={() => tohost({ kind: ToHost.AppsConnect, toolkit: app })}><Blocks size={12} /><span class="fm-name">Connect {app}</span><ChevronRight size={12} /></button>
              {/each}
              {#if goal.view || goal.routine}
                <p class="fm-note">{[goal.view && `View: ${goal.view}`, goal.routine && `Routine: ${goal.routine}`].filter(Boolean).join(' · ')}</p>
              {/if}
            </div>
          {/if}
        </div>
      {/each}
    </div>
    <form class="fm-group" onsubmit={(event) => add(event, term)}>
      <input class="fm-search" bind:value={drafts[term]} maxlength={GOAL_MAX_CHARS} placeholder="Add a goal" aria-label="Add a {TERM_LABELS[term].toLowerCase()} goal" data-testid="goal-add-{term}" />
      {#if drafts[term].trim()}<button type="submit" class="fm-row fm-go"><span class="fm-name">Add</span></button>{/if}
    </form>
  {/each}
  {#if refused}<p class="fm-note" role="alert">{refused}</p>{/if}
</div>

<style>
  .fm-row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
  }

  .fm-group {
    display: flex;
    flex-direction: column;
  }

  .fm-search {
    box-sizing: border-box;
    width: 100%;
    min-height: var(--sh-h32);
    padding: 0 8px;
    border: 0;
    border-radius: var(--sh-r-row);
    background: var(--ui-input);
    color: inherit;
    font: inherit;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--sh-gap);
  }

  .goals .under {
    padding-left: var(--sh-row-pad);
    color: var(--ui-text-3);
  }

  .goals .under .fm-row {
    min-height: var(--sh-h28);
    color: var(--ui-text-2);
    font-size: var(--sh-t12);
  }

  .goals .under .fm-row :global(svg) {
    width: var(--sh-icon-s);
    height: var(--sh-icon-s);
  }

  .goals .under .fm-note {
    margin-block: 2px;
    font-size: var(--sh-t12);
  }

  input.fm-name {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: none;
    color: inherit;
    font: inherit;
  }

  .fm-row:focus-within {
    background: var(--sh-hover);
  }
</style>
