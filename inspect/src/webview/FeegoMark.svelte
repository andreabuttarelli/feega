<script lang="ts">
  import { GLANCE, Life, REST, nextGlance, type Look } from './glance';
  import { typingIn } from './selection-keys';
  import { BALL, FEEGO_FACES, FEEGO_SEED, fitTransform, shapeOf } from '../../../packages/faces/src';
  import GrainBody from './GrainBody.svelte';
  import FaceFeatures from './FaceFeatures.svelte';
  import { feegoFace } from './feego-face.svelte';
  import { lookBook } from './look-book.svelte';
  import { chatFaceSeed } from './chat-face-context';

  type Props = { size: number; life?: Life };

  let { size, life = Life.Still }: Props = $props();

  let eyes = $state(REST);
  let hidden = $state(typeof document !== 'undefined' && document.hidden);
  let typing = $state(false);
  let dragging = $state(false);
  const seedOf = chatFaceSeed();
  const look = $derived.by(() => {
    const seed = seedOf();

    return seed === null ? feegoFace.look : lookBook.lookOf(seed);
  });
  const row = $derived(shapeOf(look.shape));
  let calm = $state(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  const running = $derived(life === Life.Alive && !hidden && !typing && !dragging && !calm);

  $effect(() => {
    if (!running) {
      return;
    }

    let timer: ReturnType<typeof setTimeout>;
    let previous: Look | null = null;

    const wait = () => {
      const next = nextGlance(previous, Math.random);
      previous = next.look;
      timer = setTimeout(() => {
        eyes = GLANCE[next.look];
        timer = setTimeout(() => {
          eyes = REST;
          wait();
        }, next.holdMs);
      }, next.pauseMs);
    };

    wait();

    return () => {
      clearTimeout(timer);
      eyes = REST;
    };
  });
</script>

<svelte:document onvisibilitychange={() => (hidden = document.hidden)} onfocusin={(e) => (typing = typingIn(e.target as HTMLElement | null))} onfocusout={() => (typing = false)} />
<svelte:window onpointerdown={() => (dragging = true)} onpointerup={() => (dragging = false)} onpointercancel={() => (dragging = false)} />

<span class="mark" style:--size="{size}px" style:--x="{(eyes.x * BALL) / size}px" style:--y="{(eyes.y * BALL) / size}px" style:--squash={eyes.squash} style:--ms="{eyes.ms}ms" aria-hidden="true">
  <svg width={size} height={size} viewBox={`0 0 ${BALL} ${BALL}`}>
    <GrainBody shape={row.id} color={look.color} seed={FEEGO_SEED} {size} />
    <g transform={fitTransform(row)}><g class="eyes"><FaceFeatures spec={FEEGO_FACES[look.face]} /></g></g>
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
