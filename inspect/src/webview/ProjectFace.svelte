<svelte:options css="injected" />

<script lang="ts">
  import { BALL, FACES, FACE_COLORS, SHAPES, fitTransform, type Look } from '../../../packages/faces/src';
  import GrainBody from './GrainBody.svelte';
  import FaceFeatures from './FaceFeatures.svelte';

  type Props = { look: Look; size: number };

  let { look, size }: Props = $props();

  const row = $derived(SHAPES[look.shape] ?? SHAPES[0]);
  const spec = $derived(Object.values(FACES)[look.face] ?? FACES.wide);
</script>

<svg width={size} height={size} viewBox={`0 0 ${BALL} ${BALL}`} aria-hidden="true" data-testid="project-face">
  <GrainBody shape={row.id} color={FACE_COLORS[look.color].base} seed={look.seed} {size} />
  <g transform={fitTransform(row)}><FaceFeatures {spec} /></g>
</svg>

<style>
  svg {
    display: block;
    flex: none;
    overflow: visible;
  }
</style>
