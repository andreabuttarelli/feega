<svelte:options css="injected" />

<script lang="ts">
  import { PAD, VIEW, cellsFor, colorOf, outlineFor, textureOf } from '../../../packages/faces/src';

  type Props = { shape: string; color: string; seed: number; size: number };

  let { shape, color, seed, size }: Props = $props();

  const id = $props.id();
  const cells = $derived(cellsFor(size));
  const texture = $derived(textureOf(colorOf(color), cells, seed));
</script>

<clipPath id={`body-${id}`}><path d={outlineFor(shape)} /></clipPath>
<g clip-path={`url(#body-${id})`}>
  <g transform={`translate(${-PAD} ${-PAD}) scale(${VIEW / cells})`}>
    {#each texture.shades as one (one.fill)}<path d={one.path} fill={one.fill} />{/each}
  </g>
</g>
