<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import Shapes from '@lucide/svelte/icons/shapes';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Table2 from '@lucide/svelte/icons/table-2';
  import Workflow from '@lucide/svelte/icons/workflow';
  import { GOALS, Goal, SURPRISE } from '../welcome/welcome';
  import GoalPreview from './GoalPreview.svelte';
  import { choiceAt } from './welcome-choices';

  type Props = { goals: Goal[]; picked: Goal[]; onsurprise: () => void; ontoggle: (goal: Goal) => void };

  let { goals, picked, onsurprise, ontoggle }: Props = $props();

  const ICONS = { [Goal.Interface]: MousePointerClick, [Goal.Paths]: Workflow, [Goal.Boards]: Shapes, [Goal.Data]: Table2, [Goal.View]: ChartColumn };
  const ICON_PX = 15;
  const STARS = [
    { x: 20, y: 18, r: 3 },
    { x: 58, y: 46, r: 2.4 },
    { x: 96, y: 14, r: 2 },
    { x: 126, y: 40, r: 4 },
    { x: 150, y: 20, r: 2 }
  ];
  const SPARK_AT = 3;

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
  <button type="button" class="option surprise" data-testid="welcome-surprise" onclick={onsurprise}>
    <span class="words">
      <span class="label"><Sparkles size={ICON_PX} />Surprise me</span>
      <span class="detail">I look at your app and show you the best I can do</span>
    </span>
    <svg class="sky" viewBox="0 0 170 60" preserveAspectRatio="xMaxYMid meet" aria-hidden="true">
      <path class="orbit" d="M6 52C48 30 104 30 164 8" />
      {#each STARS as star, at (at)}<circle class={at === SPARK_AT ? 'spark' : 'star'} cx={star.x} cy={star.y} r={star.r} />{/each}
    </svg>
    <kbd>1</kbd>
  </button>
  {#each goals as goal, at (goal)}
    {@const Icon = ICONS[goal]}
    {@const on = picked.includes(goal)}
    <button type="button" class="option" class:on aria-pressed={on} data-testid="welcome-goal-{goal}" onclick={() => ontoggle(goal)}>
      <span class="picture"><GoalPreview {goal} /></span>
      <span class="words">
        <span class="label"><Icon size={ICON_PX} />{GOALS[goal].label}</span>
        <span class="detail">{GOALS[goal].detail}</span>
      </span>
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

  button {
    position: relative;
    min-width: 0;
    padding: 0;
    overflow: hidden;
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

  button:focus-visible {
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

  .option {
    display: grid;
    grid-template-rows: 62px auto;
  }

  .picture {
    min-height: 0;
    padding: 8px 8px 0;
  }

  .words {
    display: grid;
    gap: 2px;
    min-width: 0;
    padding: 8px 11px 9px;
  }

  .label {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow: hidden;
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .label :global(svg) {
    flex-shrink: 0;
    color: var(--ui-text-2);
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

  .surprise {
    grid-column: 1 / -1;
    grid-template-rows: none;
    grid-template-columns: 1fr 40%;
    align-items: center;
    height: 74px;
  }

  .option:last-child:nth-child(even) {
    grid-column: 1 / -1;
    grid-template: auto / 46% 1fr;
    align-items: center;
    height: 74px;
  }

  .option:last-child:nth-child(even) .picture {
    height: 100%;
    box-sizing: border-box;
    padding: 6px;
  }

  .sky {
    width: 100%;
    height: 100%;
    padding: 8px 30px 8px 0;
    box-sizing: border-box;
  }

  .orbit {
    fill: none;
    stroke: color-mix(in srgb, var(--ui-text) 30%, transparent);
    stroke-width: 1.4;
    stroke-dasharray: 3 4;
  }

  .star {
    fill: color-mix(in srgb, var(--ui-text) 55%, transparent);
  }

  .spark {
    fill: #ff5100;
  }
</style>
