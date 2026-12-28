<script lang="ts">
  import { CENTRE, arcPath, decalTransform, type FaceSpec } from '../../../packages/faces/src';

  type Props = { spec: FaceSpec };

  let { spec }: Props = $props();

  const ARC_WEIGHT = 3;
</script>

<g transform={`rotate(${spec.roll} ${CENTRE} ${CENTRE})`} fill="#fff">
  {#each spec.features as feature, at (at)}
    <g transform={decalTransform(feature.x + spec.yaw, feature.y, feature.kind === 'capsule' ? feature.tilt : 0)}>
      {#if feature.kind === 'arc'}
        <path d={arcPath(feature)} fill="none" stroke="#fff" stroke-width={feature.weight ?? ARC_WEIGHT} stroke-linecap="round" />
      {:else}
        {@const w = feature.kind === 'dot' ? feature.r * 2 : feature.w}
        {@const h = feature.kind === 'dot' ? feature.r * 2 : feature.h}
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={Math.min(w, h) / 2} />
      {/if}
    </g>
  {/each}
</g>
