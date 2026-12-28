<script lang="ts">
  import { Life, REST } from './glance';
  import { keepAlive } from './alive';
  import { BALL, FEEGO_FACES, FEEGO_SEED, fitTransform, shapeOf } from '../../../packages/faces/src';
  import GrainBody from '../../../packages/faces/src/GrainBody.svelte';
  import FaceFeatures from '../../../packages/faces/src/FaceFeatures.svelte';
  import { feegoFace } from './feego-face.svelte';
  import { lookBook } from './look-book.svelte';
  import { chatFaceSeed } from './chat-face-context';

  type Props = { size: number; life?: Life };

  let { size, life = Life.Alive }: Props = $props();

  let eyes = $state(REST);
  let hidden = $state(typeof document !== 'undefined' && document.hidden);
  let expression = $state<string | null>(null);
  let element = $state<HTMLElement>();
  let dragging = $state(false);
  const seedOf = chatFaceSeed();
  const look = $derived.by(() => {
    const seed = seedOf();

    return seed === null ? feegoFace.look : lookBook.lookOf(seed);
  });
  const row = $derived(shapeOf(look.shape));
  let calm = $state(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  const running = $derived(life === Life.Alive && !hidden && !dragging && !calm);

  $effect(() => {
    if (!running) {
      return;
    }
    const stop = keepAlive(element ?? null, () => look.face, (next, face) => ((eyes = next), (expression = face)));

    return () => {
      stop();
      eyes = REST;
      expression = null;
    };
  });
</script>

<svelte:document onvisibilitychange={() => (hidden = document.hidden)} />
<svelte:window onpointerdown={() => (dragging = true)} onpointerup={() => (dragging = false)} onpointercancel={() => (dragging = false)} />

<span bind:this={element} class="mark" data-face={expression ?? look.face} style:--size="{size}px" style:--x="{(eyes.x * BALL) / size}px" style:--y="{(eyes.y * BALL) / size}px" style:--squash={eyes.squash} style:--ms="{eyes.ms}ms" aria-hidden="true">
  <svg width={size} height={size} viewBox={`0 0 ${BALL} ${BALL}`}>
    <GrainBody shape={row.id} color={look.color} seed={FEEGO_SEED} {size} />
    <g transform={fitTransform(row)}><g class="eyes"><FaceFeatures spec={FEEGO_FACES[expression ?? look.face]} /></g></g>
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

  .eyes {
    transform-box: view-box;
    transform-origin: 20px 20px;
    transform: translate(var(--x, 0), var(--y, 0)) scaleY(var(--squash, 1));
    transition: transform var(--ms, 300ms) ease-in-out;
  }

  @media (prefers-reduced-motion: reduce) {
    .eyes {
      transition: none;
    }
  }
</style>
