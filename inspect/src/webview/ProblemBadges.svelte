<script lang="ts">
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import type { Rect } from '../messages';
  import { ACTION_LABEL, actionsOf, type ProblemAction } from './problem-actions';
  import { shown, type Problem, type ProblemPin } from './problem-pins';

  type Props = { pins: ProblemPin[]; rects: Record<string, Rect | null>; scale: number; onact: (problem: Problem, action: ProblemAction) => void; onselect: (pin: ProblemPin) => void };

  let { pins, rects, scale, onact, onselect }: Props = $props();

  const BADGE_PX = 18;
</script>

{#each pins as pin (pin.id)}
  {@const rect = rects[pin.id]}
  {#if shown(rect)}
    <div class="problem" data-testid="problem-badge" data-severity={pin.severity} data-count={pin.problems.length} style={`left:${rect.x * scale - BADGE_PX / 2}px;top:${(rect.y + rect.height) * scale - BADGE_PX / 2}px`} onpointerdown={(e) => e.stopPropagation()} role="presentation">
      <button type="button" class="dot" aria-label="Show problems" data-testid="problem-dot" onclick={(e) => (e.stopPropagation(), onselect(pin))}>
        {#if pin.problems.length > 1}<span class="count">{pin.problems.length}</span>{:else}<TriangleAlert size={10} strokeWidth={2.25} />{/if}
      </button>
      <div class="card" data-testid="problem-card" role="dialog" aria-label="Problems">
        {#each pin.problems as problem (problem.id)}
          <div class="card-body" data-testid="problem-item" data-severity={problem.severity}>
            <span class="kind"><i class="mark"></i>{problem.from} · {problem.label}</span>
            <p>{problem.text}</p>
            <span class="acts">
              {#each actionsOf(problem) as action (action)}
                <button type="button" data-testid={`problem-${action}`} onclick={(e) => (e.stopPropagation(), onact(problem, action))}>{ACTION_LABEL[action]}</button>
              {/each}
            </span>
          </div>
        {/each}
        <small>{pin.source.file}:{pin.source.line}</small>
      </div>
    </div>
  {/if}
{/each}

<style>
  .problem {
    position: absolute;
    z-index: 5;
  }

  .count {
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
  }

  .mark {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-right: 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  .card-body[data-severity='error'] .mark {
    background: var(--ui-danger, #e5484d);
  }

  .card-body[data-severity='info'] .mark {
    background: var(--ui-accent);
  }

  .dot {
    display: grid;
    padding: 0;
    border: 0;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
    color: var(--ui-accent-ink);
    box-shadow:
      0 0 0 2px #fff,
      0 2px 6px rgb(0 0 0 / 35%);
    cursor: pointer;
  }

  .problem[data-severity='info'] .dot {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .problem[data-severity='error'] .dot {
    background: var(--ui-danger, #e5484d);
    color: #fff;
  }

  .card {
    position: absolute;
    top: 100%;
    left: 0;
    display: none;
    padding-top: 6px;
  }

  .problem:hover .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 60vh;
    overflow: auto;
  }

  .card small {
    padding: 0 var(--ui-space-3);
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .card-body {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    width: 230px;
    padding: var(--ui-space-2) var(--ui-space-3);
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent),
      0 6px 20px color-mix(in srgb, #000 28%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .kind {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  p {
    margin: 0;
  }

  small {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 2px;
  }

  .card-body button {
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .card-body button:hover {
    background: var(--ui-input-hover);
  }
</style>
