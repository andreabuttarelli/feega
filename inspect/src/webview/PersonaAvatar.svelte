<svelte:options css="injected" />

<script lang="ts">
  import { untrack } from 'svelte';
  import type { AvatarFace } from '../../../packages/faces/src';
  import { BALL, FEEGO_SEED, fitTransform, shapeOf } from '../../../packages/faces/src';
  import GrainBody from '../../../packages/faces/src/GrainBody.svelte';
  import LivingFace from '../../../packages/faces/src/LivingFace.svelte';
  import { lookBook } from './look-book.svelte';

  type Props = { seed: string; size?: number; label?: string; face?: AvatarFace; color?: string; busy?: boolean; react?: string };

  let { seed, size = 22, label = '', face, color, busy = false, react }: Props = $props();

  const HASH_PRIME = 31;
  const SEED_BUCKETS = 14;
  const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

  let popped = $state(false);

  const look = $derived(lookBook.lookOf(seed));
  const fill = $derived(color ?? look.color);
  const row = $derived(shapeOf(look.shape));
  const grain = $derived(lookBook.isFeego(seed) ? FEEGO_SEED : [...seed].reduce((sum, char) => (sum * HASH_PRIME + char.charCodeAt(0)) % SEED_BUCKETS, 0));

  const pop = () => {
    if (window.matchMedia?.(REDUCED_MOTION).matches) {
      return;
    }
    popped = false;
    requestAnimationFrame(() => (popped = true));
  };

  let reacted = untrack(() => react);

  $effect(() => {
    if (react === reacted) {
      return;
    }
    reacted = react;
    pop();
  });
</script>

<svg class="persona-avatar" class:busy viewBox={`0 0 ${BALL} ${BALL}`} width={size} height={size} role={label ? 'img' : 'presentation'} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'} data-testid="persona-avatar" data-face={look.face} data-color={fill} data-shape={row.id} onpointerenter={pop}>
  <GrainBody shape={row.id} color={fill} seed={grain} {size} />
  <g transform={fitTransform(row)}>
    <g class="react" class:pop={popped} onanimationend={() => (popped = false)}>
      <LivingFace start={face ?? look.face} />
    </g>
  </g>
</svg>

<style>
  .persona-avatar {
    display: block;
    flex: none;
    overflow: visible;
  }

  .react {
    transform-box: view-box;
    transform-origin: 20px 20px;
  }

  .persona-avatar.busy {
    animation: avatar-breathe 2.4s ease-in-out infinite;
  }

  .react.pop {
    animation: avatar-pop 700ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  @keyframes avatar-pop {
    0%,
    100% {
      transform: scale(1) translateY(0);
    }
    35% {
      transform: scale(1.16) translateY(-1.5px);
    }
    70% {
      transform: scale(0.98) translateY(0);
    }
  }

  @keyframes avatar-breathe {
    0%,
    100% {
      transform: scale(1);
    }
    50% {
      transform: scale(1.04);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .persona-avatar.busy,
    .react.pop {
      animation: none;
    }
  }
</style>
