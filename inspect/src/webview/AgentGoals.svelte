<script lang="ts">
  import { TERM_LABELS, Term, type Goal } from '../goals/goals';
  import { ToHost, type HostMessage } from '../messages';
  import { AppCategory } from '../host/apps-view';
  import { appName } from '../goals/app-name';
  import { APP_MARKS } from './app-marks';
  import { connectors } from './connectors.svelte';
  import Segmented from './Segmented.svelte';

  type Props = { goals: Goal[]; tohost: (message: HostMessage) => void };

  let { goals, tohost }: Props = $props();

  const TERMS = Object.values(Term).map((value) => ({ value, label: TERM_LABELS[value] }));

  let term = $state<Term>(Term.Short);

  const shown = $derived(goals.filter((goal) => goal.term === term));
  const toolkitOf = (slug: string) => connectors.view?.toolkits.find((each) => each.slug === slug);
  const nameOf = (slug: string) => toolkitOf(slug)?.name ?? appName(slug);

  $effect(() => tohost({ kind: ToHost.GoalsList }));

  $effect(() => tohost({ kind: ToHost.AppsList, filter: { search: '', category: AppCategory.All } }));
</script>

<div class="fm-kit" data-testid="agent-goals">
  <div class="fm-group">
    <div class="fm-row"><span class="fm-name">term</span><Segmented options={TERMS} value={term} label="Term" testid="goal-tab" onpick={(next) => (term = next)} /></div>
  </div>
  <div role="list" aria-label="{TERM_LABELS[term]} goals">
    {#each shown as goal (goal.id)}
      <div class="fm-group" role="listitem" data-testid="goal-row">
        <p class="words">{goal.text}</p>
        {#if goal.view || goal.routine}<p class="fm-note">{[goal.view && `view: ${goal.view}`, goal.routine && `routine: ${goal.routine}`].filter(Boolean).join(' · ')}</p>{/if}
        {#each goal.apps as app (app)}
          {@const logo = toolkitOf(app)?.logo}
          {@const mark = APP_MARKS[app]}
          <button type="button" class="fm-row" data-testid="goal-app" onclick={() => tohost({ kind: ToHost.AppsConnect, toolkit: app })}>
            {#if logo}<img src={logo} alt="" />{:else if mark}<svg viewBox="0 0 24 24" fill={mark.fill} aria-hidden="true"><path d={mark.path} /></svg>{/if}
            <span class="fm-name">Connect {nameOf(app)}</span>
          </button>
        {/each}
      </div>
    {:else}
      <p class="fm-note">No goals yet</p>
    {/each}
  </div>
  <p class="fm-note">Ask the agent in chat to change this list</p>
</div>

<style>
  .words {
    margin: 0;
    padding: 8px var(--sh-row-pad);
    overflow-wrap: anywhere;
    color: var(--ui-text);
    font-size: var(--sh-t16);
    line-height: 1.4;
  }

  img {
    width: var(--sh-icon);
    height: var(--sh-icon);
    border-radius: 3px;
  }
</style>
