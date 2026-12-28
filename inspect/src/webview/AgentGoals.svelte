<script lang="ts">
  import { TERM_LABELS, Term, type Goal } from '../goals/goals';
  import { ToHost, type HostMessage } from '../messages';
  import { AppCategory } from '../host/apps-view';
  import { appName } from '../goals/app-name';
  import { APP_MARKS } from './app-marks';
  import { connectors } from './connectors.svelte';
  import './rail-popover.css';

  type Props = { goals: Goal[]; tohost: (message: HostMessage) => void };

  let { goals, tohost }: Props = $props();

  let term = $state<Term>(Term.Short);

  const shown = $derived(goals.filter((goal) => goal.term === term));
  const toolkitOf = (slug: string) => connectors.view?.toolkits.find((each) => each.slug === slug);
  const nameOf = (slug: string) => toolkitOf(slug)?.name ?? appName(slug);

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
    {#each shown as goal (goal.id)}
      <div class="goal" role="listitem" data-testid="goal-row">
        <p class="text">{goal.text}</p>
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
    {:else}
      <p class="face-note empty">No goals yet</p>
    {/each}
  </div>
  <p class="face-note hint">Ask the agent in chat to change this list</p>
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

  .text {
    margin: 0;
    padding: 4px 6px;
    overflow-wrap: anywhere;
    color: var(--ui-text);
    font-size: var(--sh-t14);
    line-height: 1.4;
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

  .empty,
  .hint {
    padding: 8px var(--sh-row-pad) 4px;
  }
</style>
