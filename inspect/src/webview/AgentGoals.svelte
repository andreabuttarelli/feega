<script lang="ts">
  import CloseButton from './CloseButton.svelte';
  import { GoalOp, GOALS_MAX, GOAL_MAX_CHARS, TERM_LABELS, Term, type Goal } from '../goals/goals';
  import { ToHost, type HostMessage } from '../messages';
  import { AppCategory } from '../host/apps-view';
  import { appName } from '../goals/app-name';
  import { APP_MARKS } from './app-marks';
  import { connectors } from './connectors.svelte';
  import './rail-popover.css';

  type Props = { goals: Goal[]; refused: string; tohost: (message: HostMessage) => void };

  let { goals, refused, tohost }: Props = $props();

  let term = $state<Term>(Term.Short);
  let drafts = $state<Record<Term, string>>({ [Term.Short]: '', [Term.Long]: '' });

  const toolkitOf = (slug: string) => connectors.view?.toolkits.find((each) => each.slug === slug);
  const nameOf = (slug: string) => toolkitOf(slug)?.name ?? appName(slug);

  const add = (event: SubmitEvent) => {
    event.preventDefault();
    if (!drafts[term].trim()) {
      return;
    }
    tohost({ kind: ToHost.GoalsChange, change: { op: GoalOp.Add, term, text: drafts[term] } });
    if (goals.length < GOALS_MAX) {
      drafts[term] = '';
    }
  };

  const rename = (goal: Goal, input: HTMLTextAreaElement) => {
    if (!input.value.trim()) {
      input.value = goal.text;
      return;
    }
    if (input.value !== goal.text) {
      tohost({ kind: ToHost.GoalsChange, change: { op: GoalOp.Change, id: goal.id, text: input.value } });
    }
  };

  const commit = (event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) => {
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    event.currentTarget.blur();
  };

  const close = (id: string) => tohost({ kind: ToHost.GoalsChange, change: { op: GoalOp.Close, id } });

  $effect(() => tohost({ kind: ToHost.GoalsList }));

  $effect(() => tohost({ kind: ToHost.AppsList, filter: { search: '', category: AppCategory.All } }));
</script>

<div class="goals" data-testid="agent-goals">
  <div class="face-intro">
    <p class="face-title">Project goals</p>
    <p class="face-note">What your agents work toward</p>
  </div>
  <div class="phone-tabs" role="tablist" aria-label="Term">
    {#each Object.values(Term) as each (each)}
      <button type="button" role="tab" class="phone-tab" class:active={term === each} aria-selected={term === each} data-testid="goal-tab-{each}" onclick={() => (term = each)}>{TERM_LABELS[each]}</button>
    {/each}
  </div>
  <div class="list" role="list" aria-label="{TERM_LABELS[term]} goals">
    {#each goals.filter((goal) => goal.term === term) as goal (goal.id)}
      <div class="goal" role="listitem" data-testid="goal-row">
        <div class="top">
          <textarea rows="1" value={goal.text} maxlength={GOAL_MAX_CHARS} aria-label="Goal" onkeydown={commit} onchange={(event) => rename(goal, event.currentTarget)}></textarea>
          <span data-testid="goal-close"><CloseButton label="Close {goal.text}" onclose={() => close(goal.id)} /></span>
        </div>
        {#each goal.apps as app (app)}
          {@const logo = toolkitOf(app)?.logo}
          {@const mark = APP_MARKS[app]}
          <button type="button" class="phone-cta secondary" data-testid="goal-app" onclick={() => tohost({ kind: ToHost.AppsConnect, toolkit: app })}>
            {#if logo}<img src={logo} alt="" />{:else if mark}<svg viewBox="0 0 24 24" fill={mark.fill} aria-hidden="true"><path d={mark.path} /></svg>{/if}
            <span>Connect {nameOf(app)}</span>
          </button>
        {/each}
        {#if goal.view || goal.routine}<p class="face-note">{[goal.view && `View: ${goal.view}`, goal.routine && `Routine: ${goal.routine}`].filter(Boolean).join(' · ')}</p>{/if}
      </div>
    {/each}
  </div>
  <form class="phone-actions" onsubmit={add}>
    <input class="phone-cta secondary field" bind:value={drafts[term]} maxlength={GOAL_MAX_CHARS} placeholder="Add a goal" aria-label="Add a {TERM_LABELS[term].toLowerCase()} goal" data-testid="goal-add-{term}" />
    {#if drafts[term].trim()}<button type="submit" class="phone-cta primary">Add</button>{/if}
  </form>
  {#if refused}<p class="face-note refused" role="alert">{refused}</p>{/if}
</div>

<style>
  .goals {
    display: flex;
    flex-direction: column;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 4px;
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--sh-gap, 4px);
    padding: 6px;
    border-radius: var(--sh-r-row);
    box-shadow: inset 0 0 0 1px var(--ui-divider);
  }

  .top {
    display: flex;
    align-items: flex-start;
    gap: 4px;
  }

  textarea {
    flex: 1;
    min-width: 0;
    padding: 4px 6px;
    border: 0;
    border-radius: calc(var(--sh-r-row) - 2px);
    outline: none;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t14);
    line-height: 1.4;
    resize: none;
    field-sizing: content;
  }

  textarea:focus {
    background: var(--sh-hover);
  }

  .phone-cta img,
  .phone-cta svg {
    width: var(--sh-icon-s, 16px);
    height: var(--sh-icon-s, 16px);
    border-radius: 3px;
  }

  .goal .face-note {
    padding: 0 6px;
  }

  .field {
    justify-content: flex-start;
    cursor: text;
  }

  .refused {
    padding: 4px var(--sh-row-pad);
  }
</style>
