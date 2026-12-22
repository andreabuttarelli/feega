<script lang="ts">
  import { untrack } from 'svelte';
  import { Place } from '../agents/agent-place-kind';
  import AgentCursors from './AgentCursors.svelte';
  import { placeSpots, whoIs, type AgentCursorView } from './agent-place';
  import { spots, type Spot } from './agent-spots.svelte';
  import { lookBook } from './look-book.svelte';
  import { roster } from './roster.svelte';

  type Props = { open: string | null; drawn: boolean };

  const TITLE = '[data-testid="dashboard-title"]';
  const NEAR_TITLE_PX = 24;

  let { open, drawn }: Props = $props();

  let layer = $state<HTMLElement>();
  let cursors = $state.raw<AgentCursorView[]>([]);

  async function where(spot: Spot) {
    const area = layer?.parentElement;
    if (!area || spot.place !== Place.Data || (spot.id && spot.id !== open)) {
      return null;
    }
    const box = area.getBoundingClientRect();
    const title = area.querySelector(TITLE)?.getBoundingClientRect();

    return title ? { x: title.right - box.left + NEAR_TITLE_PX, y: title.top - box.top + title.height / 2 } : { x: box.width / 2, y: box.height / 3 };
  }

  $effect(() => {
    const heard = spots.list;
    drawn;
    let current = true;
    void untrack(() => placeSpots(heard, where, (agent) => whoIs(agent, roster.defs), (seed) => lookBook.lookOf(seed).color)).then((placed) => current && (cursors = placed));

    return () => (current = false);
  });
</script>

<div class="layer" bind:this={layer}>
  <AgentCursors {cursors} clock={spots.clock} />
</div>

<style>
  .layer {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    pointer-events: none;
    z-index: 31;
  }
</style>
