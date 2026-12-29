<script lang="ts">
  import { Life } from './glance';
  import { BALL, FEEGO_SEED, Pace, fitTransform, shapeOf } from '../../../packages/faces/src';
  import GrainBody from '../../../packages/faces/src/GrainBody.svelte';
  import LivingFace from '../../../packages/faces/src/LivingFace.svelte';
  import { feegoFace } from './feego-face.svelte';
  import { lookBook } from './look-book.svelte';
  import { chatFaceSeed } from './chat-face-context';

  type Props = { size: number; life?: Life; seed?: string };

  let { size, life = Life.Alive, seed: given }: Props = $props();

  const seedOf = chatFaceSeed();
  const look = $derived.by(() => {
    const seed = given ?? seedOf();

    return seed === null ? feegoFace.look : lookBook.lookOf(seed);
  });
  const row = $derived(shapeOf(look.shape));
</script>

<span class="mark" data-face={look.face} style:--size="{size}px" aria-hidden="true">
  <svg width={size} height={size} viewBox={`0 0 ${BALL} ${BALL}`}>
    <GrainBody shape={row.id} color={look.color} seed={FEEGO_SEED} {size} />
    <g transform={fitTransform(row)}><LivingFace start={look.face} pace={life === Life.Alive ? Pace.Looping : Pace.Held} /></g>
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
