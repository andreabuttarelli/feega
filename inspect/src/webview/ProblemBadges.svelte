<script lang="ts">
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import type { Rect } from '../messages';
  import { anchorOf, placeCard, type CardSpot } from './float-card';
  import { portal } from './portal';
  import { ACTION_LABEL, actionsOf, type ProblemAction } from './problem-actions';
  import { shown, type Problem, type ProblemPin } from './problem-pins';

  type Props = { area?: HTMLElement | null; pins: ProblemPin[]; rects: Record<string, Rect | null>; scale: number; onact: (problem: Problem, action: ProblemAction) => void; onselect: (pin: ProblemPin) => void };

  let { area = null, pins, rects, scale, onact, onselect }: Props = $props();

  const BADGE_PX = 18;
  const CLOSE_DELAY_MS = 150;

  let openId = $state<string | null>(null);
  let dots = $state<Record<string, HTMLElement | undefined>>({});
  let cardEl = $state<HTMLElement | null>(null);
  let spot = $state<CardSpot | null>(null);
  let innerWidth = $state(0);
  let innerHeight = $state(0);
  let closing: ReturnType<typeof setTimeout> | undefined;

  const open = $derived(pins.find((pin) => pin.id === openId) ?? null);

  const keepOpen = () => clearTimeout(closing);

  function show(id: string) {
    keepOpen();
    openId = id;
  }

  function leave() {
    keepOpen();
    closing = setTimeout(() => ((openId = null), (spot = null)), CLOSE_DELAY_MS);
  }

  const swallow = (e: Event) => e.stopPropagation();

  $effect(() => {
    const dot = openId ? dots[openId] : undefined;
    const card = cardEl;
    const element = openId ? rects[openId] : null;
    if (!dot || !card || !element) {
      return;
    }

    const box = dot.getBoundingClientRect();
    const canvas = area?.getBoundingClientRect();
    const view = canvas ? { x: canvas.left, y: canvas.top, width: canvas.width, height: canvas.height } : { x: 0, y: 0, width: innerWidth, height: innerHeight };
    spot = placeCard({ anchor: anchorOf({ x: box.left, y: box.top, width: box.width, height: box.height }, element, scale), card: { width: card.offsetWidth, height: card.scrollHeight }, view });
  });
</script>

<svelte:window bind:innerWidth bind:innerHeight />

{#each pins as pin (pin.id)}
  {@const rect = rects[pin.id]}
  {#if shown(rect)}
    <div class="problem" data-testid="problem-badge" data-severity={pin.severity} data-count={pin.problems.length} style={`left:${rect.x * scale - BADGE_PX / 2}px;top:${(rect.y + rect.height) * scale - BADGE_PX / 2}px`} onpointerdown={swallow} onpointerenter={() => show(pin.id)} onpointerleave={leave} role="presentation">
      <button type="button" class="dot" aria-label="Show problems" data-testid="problem-dot" bind:this={dots[pin.id]} onclick={(e) => (e.stopPropagation(), onselect(pin))}>
        {#if pin.problems.length > 1}<span class="count">{pin.problems.length}</span>{:else}<TriangleAlert size={10} strokeWidth={2.25} />{/if}
      </button>
    </div>
  {/if}
{/each}

{#if open}
  <div class="card" data-testid="problem-card" role="dialog" aria-label="Problems" tabindex="-1" use:portal bind:this={cardEl} style={`cursor:default;left:${spot?.left ?? 0}px;top:${spot?.top ?? 0}px;max-width:${spot ? `${spot.maxWidth}px` : 'none'};max-height:${spot ? `${spot.maxHeight}px` : 'none'};visibility:${spot ? 'visible' : 'hidden'}`} onpointerenter={keepOpen} onpointerleave={leave} onpointerdown={swallow} onpointerup={swallow} onclick={swallow} ondblclick={swallow} oncontextmenu={swallow}>
    {#each open.problems as problem (problem.id)}
      <div class="card-body" data-testid="problem-item" data-severity={problem.severity}>
        <span class="kind"><i class="mark"></i>{problem.from} · {problem.label}</span>
        <p>{problem.text}</p>
        <span class="acts">
          {#each actionsOf(problem) as action (action)}
            <button type="button" style="cursor:pointer" data-testid={`problem-${action}`} onclick={(e) => (e.stopPropagation(), onact(problem, action))}>{ACTION_LABEL[action]}</button>
          {/each}
        </span>
      </div>
    {/each}
    <small>{open.source.file}:{open.source.line}</small>
  </div>
{/if}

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
    position: fixed;
    z-index: 1000;
    box-sizing: border-box;
    width: 230px;
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    padding: var(--ui-space-2) var(--ui-space-3);
    overflow: auto;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent),
      0 6px 20px color-mix(in srgb, #000 28%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .card small {
    overflow-wrap: anywhere;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .card-body {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .card-body + .card-body {
    padding-top: var(--ui-space-2);
    border-top: 1px solid color-mix(in srgb, var(--ui-text) 10%, transparent);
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
