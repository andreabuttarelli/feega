<script lang="ts">
  import { BALL, fitTransform, shapeOf } from './body';
  import { DEFAULT_FEEGO, FEEGO_SEED } from './feego';
  import GrainBody from './GrainBody.svelte';
  import LivingFace from './LivingFace.svelte';

  type Props = { size: number; x?: number; y?: number };

  let { size, x = 0, y = 0 }: Props = $props();

  const row = shapeOf(DEFAULT_FEEGO.shape);
</script>

<svg width={size} height={size} viewBox={`0 0 ${BALL} ${BALL}`} data-testid="feego-face" aria-hidden="true">
  <GrainBody shape={row.id} color={DEFAULT_FEEGO.color} seed={FEEGO_SEED} {size} />
  <g transform={fitTransform(row)}>
    <g style:transform="translate({(x * BALL) / size}px, {(y * BALL) / size}px)">
      <LivingFace start={DEFAULT_FEEGO.face} />
    </g>
  </g>
</svg>

<style>
  svg {
    display: block;
    overflow: visible;
  }
</style>
