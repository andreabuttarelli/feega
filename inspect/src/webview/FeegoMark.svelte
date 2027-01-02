<script lang="ts">
  import { Life } from './glance';
  import { BALL, FEEGO_FACES, FEEGO_SEED, Pace, fitTransform, shapeOf, type FeegoLook } from '../../../packages/faces/src';
  import FaceFeatures from '../../../packages/faces/src/FaceFeatures.svelte';
  import GrainBody from '../../../packages/faces/src/GrainBody.svelte';
  import LivingFace from '../../../packages/faces/src/LivingFace.svelte';
  import { feegoFace } from './feego-face.svelte';
  import { lookBook } from './look-book.svelte';
  import { chatFaceSeed } from './chat-face-context';

  type Props = { size: number; life?: Life; seed?: string; look?: FeegoLook };

  let { size, life = Life.Alive, seed: given, look: chosen }: Props = $props();

  const seedOf = chatFaceSeed();
  const look = $derived.by(() => {
    if (chosen) {
      return chosen;
    }
    const seed = given ?? seedOf();

    return seed === null ? feegoFace.look : lookBook.lookOf(seed);
  });
  const row = $derived(shapeOf(look.shape));
</script>

<span class="mark" data-face={look.face} data-color={look.color} data-shape={row.id} style:--size="{size}px" aria-hidden="true">
  <svg width={size} height={size} viewBox={`0 0 ${BALL} ${BALL}`}>
    <GrainBody shape={row.id} color={look.color} seed={FEEGO_SEED} {size} />
    <g transform={fitTransform(row)}>
      {#if life === Life.Alive}
        <LivingFace start={look.face} pace={Pace.Looping} />
      {:else}
        <FaceFeatures spec={FEEGO_FACES[look.face]!} />
      {/if}
    </g>
  </svg>
</span>

<style>
  .mark {
    display: block;
    flex: none;
    width: var(--size);
    height: var(--size);
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
</style>
