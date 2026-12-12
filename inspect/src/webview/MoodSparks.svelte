<script lang="ts">
  import { METERS, type MoodPoint } from '../swarm/mood';
  import { METER_COLOR } from './swarm-look';

  type Props = { timeline: MoodPoint[] };

  let { timeline }: Props = $props();

  const W = 132;
  const H = 30;
  const MAX = 100;

  const pointsOf = (key: (typeof METERS)[number]) => timeline.map((point, i) => `${timeline.length === 1 ? W / 2 : (i / (timeline.length - 1)) * W},${H - (point.mood[key] / MAX) * H}`).join(' ');
</script>

{#if timeline.length > 0}
  <svg class="sparks" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Mood over the steps" data-testid="swarm-sparks">
    {#each METERS as meter (meter)}
      <polyline points={pointsOf(meter)} fill="none" stroke={METER_COLOR[meter]} stroke-width="1.5" stroke-linejoin="round" data-meter={meter} />
    {/each}
  </svg>
{/if}

<style>
  .sparks {
    display: block;
    overflow: visible;
  }
</style>
