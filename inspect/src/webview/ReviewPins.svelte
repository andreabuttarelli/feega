<script lang="ts">
  import { lookOf } from '../personas/findings';
  import type { ReviewPin } from '../personas/review-pins';
  import { ReviewStatus, type ReviewNote } from '../personas/reviews';
  import type { Rect } from '../messages';
  import { inkOf } from './swarm-look';

  type Props = { pins: ReviewPin[]; rects: Record<string, Rect | null>; notes: ReviewNote[]; names: Record<string, string>; scale: number; onfix: (note: ReviewNote) => void; onreview: (note: ReviewNote) => void; onresolve: (note: ReviewNote) => void };

  let { pins, rects, notes, names, scale, onfix, onreview, onresolve }: Props = $props();

  const PIN_PX = 20;
  const STACK_PX = 22;
  let open = $state<string | null>(null);

  const noteOf = (id: string) => notes.find((note) => note.id === id);
</script>

{#each pins as pin (pin.id)}
  {@const rect = rects[pin.id]}
  {@const note = noteOf(pin.id)}
  {#if rect && note}
    {@const look = lookOf(names[pin.persona] ?? pin.persona, pin.persona)}
    <div class="review" data-testid="review-pin" data-status={note.status} style={`left:${rect.x * scale - PIN_PX / 2}px;top:${rect.y * scale - PIN_PX / 2 + pin.stack * STACK_PX}px`}>
      <button type="button" class="avatar" class:maybe={pin.maybeFixed} title={`${look.name}: ${note.text}`} aria-label={`Review note by ${look.name}`} style={`background:${look.color};color:${inkOf(look.color)}`} onpointerdown={(e) => e.stopPropagation()} onclick={(e) => (e.stopPropagation(), (open = open === pin.id ? null : pin.id))}>{look.initial}</button>
      {#if open === pin.id}
        <div class="card" data-testid="review-card" role="dialog" aria-label="Review note" tabindex="-1" onpointerdown={(e) => e.stopPropagation()}>
          <b>{look.name}</b>
          <p>{note.text}</p>
          {#if pin.maybeFixed}<small>Edited since this note. Maybe fixed.</small>{/if}
          <span class="acts">
            {#if note.status === ReviewStatus.MaybeFixed}<button type="button" data-testid="review-rereview" onclick={() => onreview(note)}>Re-review</button>{/if}
            <button type="button" data-testid="review-fix" onclick={() => onfix(note)}>Fix with agent</button>
            <button type="button" data-testid="review-resolve" onclick={() => ((open = null), onresolve(note))}>Resolve</button>
          </span>
        </div>
      {/if}
    </div>
  {/if}
{/each}

<style>
  .review {
    position: absolute;
    z-index: 5;
  }

  .avatar {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 2px solid #fff;
    border-radius: 50%;
    box-shadow: 0 2px 6px rgb(0 0 0 / 35%);
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
  }

  .avatar.maybe {
    opacity: 0.6;
    border-style: dashed;
  }

  .card {
    position: absolute;
    top: 24px;
    left: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 220px;
    padding: var(--ui-space-2) var(--ui-space-3);
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent),
      0 6px 20px color-mix(in srgb, #000 28%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  p {
    margin: 0;
  }

  small {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .acts button {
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

  .acts button:hover {
    background: var(--ui-input-hover);
  }
</style>
