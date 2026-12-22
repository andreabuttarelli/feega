<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import Shapes from '@lucide/svelte/icons/shapes';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Table2 from '@lucide/svelte/icons/table-2';
  import Workflow from '@lucide/svelte/icons/workflow';
  import { GOALS, Goal, SURPRISE } from '../welcome/welcome';
  import { choiceAt } from './welcome-choices';

  type Props = { goals: Goal[]; picked: Goal[]; onsurprise: () => void; ontoggle: (goal: Goal) => void };

  let { goals, picked, onsurprise, ontoggle }: Props = $props();

  const ICONS = { [Goal.Interface]: MousePointerClick, [Goal.Paths]: Workflow, [Goal.Boards]: Shapes, [Goal.Data]: Table2, [Goal.View]: ChartColumn };
  const ICON_PX = 20;

  function onkeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    if (event.metaKey || event.ctrlKey || event.altKey || target.closest('input, textarea, [contenteditable]')) {
      return;
    }
    const choice = choiceAt(event.key, goals);
    if (choice === null) {
      return;
    }
    event.preventDefault();
    choice === SURPRISE ? onsurprise() : ontoggle(choice);
  }
</script>

<svelte:window {onkeydown} />

<div class="choices">
  <button type="button" class="option" data-testid="welcome-surprise" onclick={onsurprise}>
    <span class="icon"><Sparkles size={ICON_PX} /></span>
    <span class="label">Surprise me</span>
    <span class="detail">I look at your app and show you the best I can do</span>
    <kbd>1</kbd>
  </button>
  {#each goals as goal, at (goal)}
    {@const Icon = ICONS[goal]}
    {@const on = picked.includes(goal)}
    <button type="button" class="option" class:on aria-pressed={on} data-testid="welcome-goal-{goal}" onclick={() => ontoggle(goal)}>
      <span class="icon"><Icon size={ICON_PX} /></span>
      <span class="label">{GOALS[goal].label}</span>
      <span class="detail">{GOALS[goal].detail}</span>
      {#if on}<span class="tick"><Check size={11} strokeWidth={3} /></span>{:else}<kbd>{at + 2}</kbd>{/if}
    </button>
  {/each}
</div>

<style>
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .option {
    position: relative;
    display: grid;
    align-content: start;
    gap: 2px;
    min-width: 0;
    padding: 10px 11px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition:
      background 0.15s,
      border-color 0.15s;
  }

  .option:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  .option:hover {
    border-color: var(--ui-text-2);
    background: var(--ui-input-hover);
  }

  .option.on {
    border-color: var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 22%, var(--ui-input));
  }

  .icon {
    display: block;
    height: 20px;
    margin-bottom: 4px;
    color: var(--ui-text-2);
  }

  .label {
    overflow: hidden;
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .detail {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.4;
  }

  kbd,
  .tick {
    position: absolute;
    top: 7px;
    right: 7px;
    display: grid;
    place-items: center;
    width: 17px;
    height: 17px;
    border-radius: 5px;
    background: color-mix(in srgb, var(--ui-text) 10%, transparent);
    color: var(--ui-text-2);
    font: 500 10px/1 var(--ui-mono, ui-monospace, monospace);
  }

  .tick {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }
</style>
