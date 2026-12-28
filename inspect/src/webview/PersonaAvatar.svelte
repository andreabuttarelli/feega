<svelte:options css="injected" />

<script lang="ts">
  import { untrack } from 'svelte';
  import type { AvatarFace } from '../agents/avatar-look';
  import { BALL, FEEGO_FACES, FEEGO_SEED, fitTransform, shapeOf, avatarBeatAt, type AvatarBeat, type AvatarMove } from '../../../packages/faces/src';
  import GrainBody from '../../../packages/faces/src/GrainBody.svelte';
  import { GAZE_ARC, GAZE_REACH_PX, LOADING_FACE_MS, decalTransform, cycleFaceAt } from './avatar-faces';
  import { MORPH_MS, applyMorph, createMorphFrame, easeInOutExpo, morphArcPath, planMorph, toMorphSpec, type MorphSpec } from '../../../packages/faces/src';
  import { Idle } from './avatar-motion';
  import { keepAlive } from './alive';
  import { REST } from './glance';
  import { lookBook } from './look-book.svelte';

  type Props = { seed: string; size?: number; label?: string; idle?: Idle; face?: AvatarFace; color?: string; busy?: boolean; avoid?: readonly AvatarFace[]; react?: string };

  let { seed, size = 22, label = '', idle = Idle.Off, face, color, busy = false, avoid = [], react }: Props = $props();

  const HASH_PRIME = 31;
  const SEED_BUCKETS = 14;
  const SEED_RANGE = 1e9;
  const GAZE_EASE = 0.16;
  const GAZE_SETTLED = 0.01;
  const POINTER_JITTER_PX = 2;
  const FIELD_INSET_PX = 14;
  const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

  let element = $state<SVGSVGElement | null>(null);
  let hovered = $state(false);
  let popped = $state(false);
  let step = $state(0);
  let beatFace = $state<AvatarFace | null>(null);
  let move = $state<AvatarMove | null>(null);
  let eyes = $state(REST);
  let tween = $state<MorphSpec | null>(null);
  let gazeX = $state(0);
  let gazeY = $state(0);

  const look = $derived(lookBook.lookOf(seed));
  const active = $derived(idle === Idle.On || idle === Idle.Alive || (idle === Idle.Hover && hovered));
  const livelier = $derived(idle === Idle.Alive);
  const resting = $derived(face ?? (look.face as AvatarFace));
  const shape = $derived(beatFace ?? (active && !prefersReduced() ? cycleFaceAt(resting, step * LOADING_FACE_MS) : resting));
  const fill = $derived(color ?? look.color);
  const row = $derived(shapeOf(look.shape));
  const grain = $derived(lookBook.isFeego(seed) ? FEEGO_SEED : [...seed].reduce((sum, char) => (sum * HASH_PRIME + char.charCodeAt(0)) % SEED_BUCKETS, 0));
  const target = $derived(toMorphSpec(FEEGO_FACES[shape]));
  const drawn = $derived(tween ?? target);

  const prefersReduced = (): boolean => window.matchMedia?.(REDUCED_MOTION).matches ?? false;

  const pop = () => {
    if (prefersReduced()) {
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

  $effect(() => {
    if (!active || prefersReduced()) {
      step = 0;
      beatFace = null;
      move = null;
      return;
    }
    if (!livelier) {
      let cycle: ReturnType<typeof setInterval>;
      const start = setTimeout(() => (cycle = setInterval(() => step++, LOADING_FACE_MS)), Math.random() * LOADING_FACE_MS);

      return () => (clearTimeout(start), clearInterval(cycle));
    }

    const seedNumber = Math.floor(Math.random() * SEED_RANGE);
    const startedAt = performance.now();
    let beatStep = 0;
    let previous: AvatarBeat | null = null;
    let timer = 0;
    let onScreen = true;

    const beat = () => {
      timer = 0;
      const next = avatarBeatAt(beatStep++, seedNumber, performance.now() - startedAt, previous, avoid);
      previous = next;
      beatFace = next.face as AvatarFace;
      if (next.move) {
        move = next.move;
      }
      timer = window.setTimeout(beat, next.holdMs);
    };
    const sync = () => {
      if (onScreen && document.visibilityState === 'visible') {
        timer ||= window.setTimeout(beat, 0);
        return;
      }
      clearTimeout(timer);
      timer = 0;
    };
    const watcher = element
      ? new IntersectionObserver(([entry]) => {
          onScreen = entry.isIntersecting;
          sync();
        })
      : null;
    watcher?.observe(element!);
    document.addEventListener('visibilitychange', sync);
    sync();

    return () => {
      clearTimeout(timer);
      beatFace = null;
      watcher?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      move = null;
    };
  });

  $effect(() => {
    if (active) {
      return;
    }
    const stop = keepAlive(element, () => untrack(() => resting), (next, expression) => ((eyes = next), (beatFace = expression as AvatarFace | null)));

    return () => {
      stop();
      eyes = REST;
      beatFace = null;
    };
  });

  let shownShape: AvatarFace | null = null;
  let shownSpec: MorphSpec | null = null;
  let morphFrame = 0;

  $effect(() => {
    const next = shape;
    if (next === shownShape) {
      return;
    }
    const first = shownShape === null;
    shownShape = next;
    const to = toMorphSpec(FEEGO_FACES[next]);
    const from = untrack(() => (tween ? ($state.snapshot(tween) as MorphSpec) : shownSpec));
    shownSpec = to;
    if (first || !from || prefersReduced()) {
      tween = null;
      return;
    }
    const plan = planMorph(from, to);
    tween = createMorphFrame(plan);
    const frame = untrack(() => tween)!;
    let startedAt = 0;
    const step = (now: number) => {
      startedAt ||= now;
      const t = Math.min(1, (now - startedAt) / MORPH_MS);
      applyMorph(plan, easeInOutExpo(t), frame);
      if (t < 1) {
        morphFrame = requestAnimationFrame(step);
        return;
      }
      morphFrame = 0;
      tween = null;
    };
    morphFrame = requestAnimationFrame(step);

    return () => cancelAnimationFrame(morphFrame);
  });

  const centreOf = (box: DOMRect) => [box.left + box.width / 2, box.top + box.height / 2] as const;

  type Field = HTMLInputElement | HTMLTextAreaElement;

  const caretEnd = (field: Field) => {
    const box = field.getBoundingClientRect();

    return field.value ? ([box.right - FIELD_INSET_PX, box.bottom - FIELD_INSET_PX] as const) : ([box.left + FIELD_INSET_PX, box.top + Math.min(FIELD_INSET_PX, box.height / 2)] as const);
  };

  $effect(() => {
    const el = element;
    if (!el || prefersReduced()) {
      return;
    }

    let px = 0;
    let py = 0;
    let havePointer = false;
    let field: Field | null = null;
    let x = 0;
    let y = 0;
    let frame = 0;

    const tick = () => {
      frame = 0;
      const [ax, ay] = centreOf(el.getBoundingClientRect());
      const watching = !!field && field.isConnected;
      const at = !active ? null : watching ? caretEnd(field!) : havePointer ? ([px, py] as const) : null;
      const tx = at ? GAZE_ARC * Math.tanh((at[0] - ax) / GAZE_REACH_PX) : 0;
      const ty = at ? GAZE_ARC * Math.tanh((at[1] - ay) / GAZE_REACH_PX) : 0;
      x += (tx - x) * GAZE_EASE;
      y += (ty - y) * GAZE_EASE;
      const settled = Math.abs(tx - x) < GAZE_SETTLED && Math.abs(ty - y) < GAZE_SETTLED;
      if (settled) {
        x = tx;
        y = ty;
      }
      gazeX = x;
      gazeY = y;
      if (!settled || watching) {
        frame = requestAnimationFrame(tick);
      }
    };
    const kick = () => {
      frame ||= requestAnimationFrame(tick);
    };
    const onMove = (event: PointerEvent) => {
      if (!active) {
        return;
      }
      if (havePointer && Math.abs(event.clientX - px) < POINTER_JITTER_PX && Math.abs(event.clientY - py) < POINTER_JITTER_PX) {
        return;
      }
      px = event.clientX;
      py = event.clientY;
      havePointer = true;
      kick();
    };
    const onFocusIn = (event: FocusEvent) => {
      const t = event.target;
      field = t instanceof HTMLTextAreaElement || t instanceof HTMLInputElement ? t : null;
      kick();
    };
    const onFocusOut = () => {
      field = null;
      kick();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
      cancelAnimationFrame(frame);
      gazeX = 0;
      gazeY = 0;
    };
  });
</script>

<svg bind:this={element} class="persona-avatar" class:busy viewBox={`0 0 ${BALL} ${BALL}`} width={size} height={size} style={`--avatar-morph-ms: ${MORPH_MS}ms`} role={label ? 'img' : 'presentation'} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'} data-testid="persona-avatar" data-face={look.face} data-color={fill} data-shape={row.id} onpointerenter={() => ((hovered = true), pop())} onpointerleave={() => (hovered = false)}>
  <GrainBody shape={row.id} color={fill} seed={grain} {size} />
  <g transform={fitTransform(row)}>
  <g class="face" class:nod={move === 'nod'} class:tilt={move === 'tilt'} class:stretch={move === 'stretch'} class:pop={popped} onanimationend={() => ((move = null), (popped = false))}>
    <g class="eyes" style:transform="translate({eyes.x}px, {eyes.y}px) scaleY({eyes.squash})" style:transition-duration="{eyes.ms}ms">
    <g transform={`rotate(${drawn.roll} 20 20)`}>
      {#each drawn.features as feature, at (at)}
        <g transform={decalTransform(feature.x + drawn.yaw + gazeX, feature.y + gazeY, feature.kind === 'blob' ? feature.tilt : 0)}>
          {#if feature.kind === 'blob'}
            <rect x={-feature.w / 2} y={-feature.h / 2} width={feature.w} height={feature.h} rx={Math.min(feature.w, feature.h) / 2} />
          {:else}
            <path d={morphArcPath(feature)} fill="none" stroke="#fff" stroke-width={feature.weight} stroke-linecap="round" />
          {/if}
        </g>
      {/each}
    </g>
    </g>
  </g>
  </g>
</svg>

<style>
  .eyes {
    transform-box: view-box;
    transform-origin: 20px 20px;
    transition-property: transform;
    transition-timing-function: ease-in-out;
  }

  .persona-avatar {
    display: block;
    flex: none;
    overflow: visible;
  }

  .face {
    fill: #fff;
    transform-box: view-box;
    transform-origin: 20px 20px;
  }

  .persona-avatar.busy {
    animation: avatar-breathe 2.4s ease-in-out infinite;
  }

  .face.nod {
    animation: avatar-nod 700ms ease-in-out;
  }

  .face.tilt {
    animation: avatar-tilt 800ms ease-in-out;
  }

  .face.stretch {
    animation: avatar-stretch 1000ms ease-in-out;
  }

  .face.pop {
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

  @keyframes avatar-nod {
    0%,
    100% {
      transform: translateY(0);
    }
    40% {
      transform: translateY(2.6px) scale(0.97);
    }
  }

  @keyframes avatar-tilt {
    0%,
    100% {
      transform: rotate(0deg);
    }
    35% {
      transform: rotate(-16deg);
    }
    70% {
      transform: rotate(7deg);
    }
  }

  @keyframes avatar-stretch {
    0%,
    100% {
      transform: scale(1);
    }
    35% {
      transform: scale(1.1) translateY(-1.5px);
    }
    70% {
      transform: scale(0.95);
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
    .face.nod,
    .face.tilt,
    .face.stretch,
    .face.pop {
      animation: none;
    }
  }
</style>
