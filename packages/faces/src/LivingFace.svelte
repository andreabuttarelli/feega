<script lang="ts">
  import { Pace, bringAlive, type Pose } from './alive';
  import { CENTRE } from './body';
  import { decalTransform } from './features';
  import { FEEGO_FACES } from './feego';
  import { morphArcPath, toMorphSpec } from './morph';

  type Props = { start: string; pace?: Pace };

  let { start, pace = Pace.Looping }: Props = $props();

  let element = $state<SVGGElement>();
  let pose = $state.raw<Pose | null>(null);

  const first = $derived(start);
  const drawn = $derived(pose?.spec ?? toMorphSpec(FEEGO_FACES[first]));

  $effect(() => {
    if (!element || pace === Pace.Held) {
      return;
    }
    const stop = bringAlive(element, first, (next) => (pose = next));

    return () => {
      stop();
      pose = null;
    };
  });
</script>

<g bind:this={element} fill="#fff" style="transform-box: view-box; transform-origin: 20px 20px" data-testid="living-face" data-expression={pose?.face ?? first}>
  <g transform={`rotate(${drawn.roll} ${CENTRE} ${CENTRE})`}>
    {#each drawn.features as feature, at (at)}
      <g transform={decalTransform(feature.x + drawn.yaw, feature.y, feature.kind === 'blob' ? feature.tilt : 0)}>
        {#if feature.kind === 'blob'}
          <rect x={-feature.w / 2} y={-feature.h / 2} width={feature.w} height={feature.h} rx={Math.min(feature.w, feature.h) / 2} />
        {:else}
          <path d={morphArcPath(feature)} fill="none" stroke="#fff" stroke-width={feature.weight} stroke-linecap="round" />
        {/if}
      </g>
    {/each}
  </g>
</g>
