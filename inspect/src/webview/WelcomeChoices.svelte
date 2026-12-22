<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import Shapes from '@lucide/svelte/icons/shapes';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Table2 from '@lucide/svelte/icons/table-2';
  import Workflow from '@lucide/svelte/icons/workflow';
  import { watchPosts } from '../../../packages/source-map/src/post-shader.js';
  import { brandOf, postColours } from '../../../packages/boards/src/post-palette';
  import { GOALS, Goal, SURPRISE } from '../welcome/welcome';
  import GoalPreview from './GoalPreview.svelte';
  import { Direction, FEEGA_COLOURS, GROUND_OF, LOOK_OF, choiceAt, coloursIn } from './welcome-choices';

  type Props = { goals: Goal[]; picked: Goal[]; colours: string[]; direction: Direction; onsurprise: () => void; ontoggle: (goal: Goal) => void };

  let { goals, picked, colours, direction, onsurprise, ontoggle }: Props = $props();

  const ICONS = { [Goal.Interface]: MousePointerClick, [Goal.Paths]: Workflow, [Goal.Boards]: Shapes, [Goal.Data]: Table2, [Goal.View]: ChartColumn };
  const ICON_PX = 15;

  const own = $derived(coloursIn(colours));
  const brand = $derived(brandOf(own.accent, own.all) ?? brandOf(FEEGA_COLOURS.accent, FEEGA_COLOURS.all));
  const paper = $derived(postColours(brand, GROUND_OF.previews).colours);
  const poster = $derived(postColours(brand, GROUND_OF[direction]));

  const shaded = (node: HTMLElement) => watchPosts(window, node);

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

<div class="choices" data-direction={direction}>
  <button type="button" class="surprise" style:--ground={poster.colours[0]} style:--ink={poster.ink} data-testid="welcome-surprise" onclick={onsurprise} use:shaded>
    <canvas data-feega-shader={LOOK_OF[direction]} data-colour-1={poster.colours[0]} data-colour-2={poster.colours[1]} data-colour-3={poster.colours[2]} data-colour-4={poster.colours[3]} data-speed="1" data-scale={direction === Direction.Poster ? '1' : '1.35'}></canvas>
    <span class="words">
      <span class="label"><Sparkles size={ICON_PX} />Surprise me</span>
      <span class="detail">I look at your app and show you the best I can do</span>
    </span>
    <kbd>1</kbd>
  </button>
  {#each goals as goal, at (goal)}
    {@const Icon = ICONS[goal]}
    {@const on = picked.includes(goal)}
    <button type="button" class="option" class:on aria-pressed={on} data-testid="welcome-goal-{goal}" onclick={() => ontoggle(goal)}>
      <span class="picture">{#if direction === Direction.Rows}<Icon size={ICON_PX} />{:else}<GoalPreview {goal} main={paper[1]} second={paper[2]} />{/if}</span>
      <span class="words">
        <span class="label">{#if direction !== Direction.Rows}<Icon size={ICON_PX} />{/if}{GOALS[goal].label}</span>
        <span class="detail">{GOALS[goal].detail}</span>
      </span>
      {#if on}<span class="tick"><Check size={11} strokeWidth={3} /></span>{:else}<kbd>{at + 2}</kbd>{/if}
    </button>
  {/each}
</div>

<style>
  .choices {
    display: grid;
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

  .words {
    display: grid;
    gap: 2px;
    min-width: 0;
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
  }

  .option .label :global(svg) {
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
    border-color: transparent;
    background: var(--ground);
    color: var(--ink);
  }

  .surprise:hover canvas {
    scale: 1.04;
  }

  .surprise canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    transition: scale 0.6s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .surprise .words {
    position: absolute;
    left: 14px;
    bottom: 12px;
  }

  .surprise .label {
    gap: 7px;
    font-size: 17px;
    letter-spacing: -0.02em;
  }

  .surprise .detail {
    color: inherit;
    opacity: 0.86;
  }

  .surprise kbd {
    background: color-mix(in srgb, var(--ink) 18%, transparent);
    color: inherit;
  }

  [data-direction='tiles'] {
    grid-template-columns: 1fr 1fr;
  }

  [data-direction='tiles'] .surprise {
    grid-column: 1 / -1;
    height: 116px;
  }

  [data-direction='tiles'] .surprise .words {
    max-width: 58%;
  }

  [data-direction='tiles'] .option {
    display: grid;
    grid-template-rows: 62px auto;
  }

  [data-direction='tiles'] .option .picture {
    min-height: 0;
    padding: 8px 8px 0;
  }

  [data-direction='tiles'] .option .words {
    padding: 8px 11px 9px;
  }

  [data-direction='tiles'] .option:last-child:nth-child(even) {
    grid-column: 1 / -1;
    grid-template: auto / 46% 1fr;
    align-items: center;
    height: 74px;
  }

  [data-direction='tiles'] .option:last-child:nth-child(even) .picture {
    height: 100%;
    box-sizing: border-box;
    padding: 6px;
  }

  [data-direction='rows'] {
    gap: 6px;
  }

  [data-direction='rows'] .surprise {
    height: 104px;
    margin-bottom: 4px;
  }

  [data-direction='rows'] .surprise .words {
    max-width: 60%;
  }

  [data-direction='rows'] .option {
    display: grid;
    grid-template-columns: 34px 1fr;
    gap: 11px;
    align-items: center;
    height: 52px;
    padding: 0 34px 0 9px;
  }

  [data-direction='rows'] .picture {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 7px;
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
  }

  [data-direction='rows'] .on .picture {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  [data-direction='rows'] .option .words {
    gap: 0;
  }

  [data-direction='rows'] .option .detail {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  [data-direction='rows'] kbd,
  [data-direction='rows'] .option .tick {
    top: calc(50% - 8.5px);
    right: 11px;
  }

  [data-direction='rows'] .surprise kbd {
    top: 10px;
  }

  [data-direction='poster'] {
    grid-template-columns: 1.08fr 1fr;
    grid-auto-rows: 78px;
  }

  [data-direction='poster'] .surprise {
    grid-row: span 5;
  }

  [data-direction='poster'] .surprise .words {
    right: 14px;
  }

  [data-direction='poster'] .surprise .label {
    font-size: 21px;
  }

  [data-direction='poster'] .option {
    display: grid;
    grid-template-rows: 1fr auto;
  }

  [data-direction='poster'] .option .picture {
    min-height: 0;
    padding: 5px 5px 0;
  }

  [data-direction='poster'] .option .words {
    padding: 3px 9px 6px;
  }

  [data-direction='poster'] .option .label {
    font-size: var(--ui-text-xs);
  }

  [data-direction='poster'] .option .detail {
    display: none;
  }
</style>
