<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { STEP_VERB, StepStatus, clockOf, undoable, working, type CloudAgent } from './cloud-agent';

  type Props = { agent: CloudAgent; onundo: (id: string) => void };

  let { agent, onundo }: Props = $props();

  const SHOWN_STEPS = 30;
  const steps = $derived(agent.steps.slice(-SHOWN_STEPS).reverse());
  const busy = $derived(working(agent));
</script>

{#if agent.steps.length}
  <details class="steps" open={busy} data-testid="cloud-steps">
    <summary data-testid="cloud-steps-summary"><ChevronRight size={12} />Claude steps ({agent.steps.length}){#if busy}<LoaderCircle size={12} class="spin" />{/if}</summary>
    <ul>
      {#each steps as step (step.id)}
        <li data-testid="cloud-step" data-status={step.status}>
          <span class="clock">{clockOf(step.at)}</span>
          <span class="label">{STEP_VERB[step.kind]} {step.label}</span>
          {#if step.status === StepStatus.Running}<LoaderCircle size={12} class="spin" />{/if}
          {#if undoable(step)}<button type="button" class="undo" aria-label="Undo" title="Undo" data-testid="cloud-step-undo" onclick={() => onundo(step.id)}><Undo2 size={12} /></button>{/if}
        </li>
      {/each}
    </ul>
  </details>
{/if}

<style>
  .steps {
    flex: none;
    margin: 0 12px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-xs);
    color: var(--ui-text-2);
  }

  summary {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 8px 0;
    cursor: pointer;
    list-style: none;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  .steps[open] summary :global(svg:first-child) {
    transform: rotate(90deg);
  }

  ul {
    margin: 0 0 8px;
    padding: 0;
    max-height: 160px;
    overflow: auto;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 0;
  }

  .clock {
    color: var(--ui-text-3);
    font-variant-numeric: tabular-nums;
  }

  .label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .undo {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .undo:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  :global(.spin) {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
