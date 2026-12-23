<script lang="ts">
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import Shapes from '@lucide/svelte/icons/shapes';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Table2 from '@lucide/svelte/icons/table-2';
  import Workflow from '@lucide/svelte/icons/workflow';
  import { GOALS, Goal, SURPRISE } from '../welcome/welcome';
  import { choiceAt } from './welcome-choices';
  import WelcomeTile from './WelcomeTile.svelte';

  type Props = { goals: Goal[]; picked: Goal[]; onsurprise: () => void; ontoggle: (goal: Goal) => void };

  let { goals, picked, onsurprise, ontoggle }: Props = $props();

  const ICONS = { [Goal.Interface]: MousePointerClick, [Goal.Paths]: Workflow, [Goal.Boards]: Shapes, [Goal.Data]: Table2, [Goal.View]: ChartColumn };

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
  <WelcomeTile icon={Sparkles} label="Surprise me" detail="I look at your app and show you the best I can do" key={1} testid="welcome-surprise" onpick={onsurprise} />
  {#each goals as goal, at (goal)}
    <WelcomeTile icon={ICONS[goal]} label={GOALS[goal].label} detail={GOALS[goal].detail} key={at + 2} on={picked.includes(goal)} testid="welcome-goal-{goal}" onpick={() => ontoggle(goal)} />
  {/each}
</div>

<style>
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
</style>
