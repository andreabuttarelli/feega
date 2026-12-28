import { avatarBeatAt, type AvatarBeat, type AvatarMove } from './beat';
import { FEEGO_FACES } from './feego';
import { MORPH_MS, applyMorph, createMorphFrame, easeInOutExpo, planMorph, toMorphSpec, type MorphPlan, type MorphSpec } from './morph';

export enum Pace {
  Looping = 'looping',
  Held = 'held'
}

export type Pose = { face: string; spec: MorphSpec };

const STAGGER_MS = 2400;
const SEED_RANGE = 1e9;
const GAZE_ARC = 4;
const GAZE_REACH_PX = 260;
const GAZE_EASE = 0.16;
const GAZE_SETTLED = 0.01;
const POINTER_JITTER_PX = 2;
const FIELD_INSET_PX = 14;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

type Field = HTMLInputElement | HTMLTextAreaElement;
type Point = readonly [number, number];

const MOVES: Record<AvatarMove, { ms: number; frames: Keyframe[] }> = {
  nod: { ms: 700, frames: [{ transform: 'translateY(0)' }, { transform: 'translateY(2.6px) scale(0.97)', offset: 0.4 }, { transform: 'translateY(0)' }] },
  tilt: { ms: 800, frames: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-16deg)', offset: 0.35 }, { transform: 'rotate(7deg)', offset: 0.7 }, { transform: 'rotate(0deg)' }] },
  stretch: { ms: 1000, frames: [{ transform: 'scale(1)' }, { transform: 'scale(1.1) translateY(-1.5px)', offset: 0.35 }, { transform: 'scale(0.95)', offset: 0.7 }, { transform: 'scale(1)' }] }
};

const wantsStill = (): boolean => globalThis.matchMedia?.(REDUCED_MOTION).matches ?? false;

const caretEnd = (field: Field): Point => {
  const box = field.getBoundingClientRect();

  return field.value ? [box.right - FIELD_INSET_PX, box.bottom - FIELD_INSET_PX] : [box.left + FIELD_INSET_PX, box.top + Math.min(FIELD_INSET_PX, box.height / 2)];
};

export function bringAlive(node: SVGElement, start: string, show: (pose: Pose) => void, random: () => number = Math.random): () => void {
  if (wantsStill()) {
    return () => {};
  }

  const seed = Math.floor(random() * SEED_RANGE);
  const startedAt = performance.now();
  let step = 0;
  let previous: Pick<AvatarBeat, 'face' | 'move'> = { face: start, move: null };
  let spec = toMorphSpec(FEEGO_FACES[start]);
  let plan: MorphPlan | null = null;
  let morphStartedAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let onScreen = true;
  let pressed = false;
  let mounted = false;
  let pointer: Point | null = null;
  let field: Field | null = null;
  const gaze = [0, 0];

  const visible = () => onScreen && document.visibilityState === 'visible';

  const morph = (now: number): boolean => {
    if (!plan) {
      return false;
    }
    morphStartedAt ||= now;
    const t = Math.min(1, (now - morphStartedAt) / MORPH_MS);
    applyMorph(plan, easeInOutExpo(t), spec);
    if (t < 1) {
      return true;
    }
    plan = null;

    return false;
  };

  const follow = (): boolean => {
    const watched = field?.isConnected ? field : null;
    const at = watched ? caretEnd(watched) : pointer;
    const box = (node.ownerSVGElement ?? node).getBoundingClientRect();
    const target = at ? [at[0] - box.left - box.width / 2, at[1] - box.top - box.height / 2].map((far) => GAZE_ARC * Math.tanh(far / GAZE_REACH_PX)) : [0, 0];
    let moving = !!watched;
    for (const axis of [0, 1]) {
      gaze[axis] += (target[axis] - gaze[axis]) * GAZE_EASE;
      if (Math.abs(target[axis] - gaze[axis]) < GAZE_SETTLED) {
        gaze[axis] = target[axis];
        continue;
      }
      moving = true;
    }

    return moving;
  };

  const tick = (now: number) => {
    frame = 0;
    const morphing = morph(now);
    const looking = follow();
    show({ face: previous.face, spec: { ...spec, features: spec.features.map((one) => ({ ...one, x: one.x + gaze[0], y: one.y + gaze[1] })) } });
    if (morphing || looking) {
      kick();
    }
  };
  const kick = () => {
    if (visible()) {
      frame ||= requestAnimationFrame(tick);
    }
  };

  const beat = () => {
    const next = avatarBeatAt(step++, seed, performance.now() - startedAt, previous);
    previous = next;
    plan = planMorph(spec, toMorphSpec(FEEGO_FACES[next.face]));
    spec = createMorphFrame(plan);
    morphStartedAt = 0;
    if (next.move) {
      node.animate?.(MOVES[next.move].frames, { duration: MOVES[next.move].ms, easing: 'ease-in-out' });
    }
    kick();
    timer = setTimeout(beat, next.holdMs);
  };

  const sync = () => {
    if (visible() && !pressed) {
      timer ??= setTimeout(beat, random() * STAGGER_MS);
      return;
    }
    clearTimeout(timer);
    timer = undefined;
  };

  const onMove = (event: PointerEvent) => {
    mounted ||= node.isConnected;
    if (mounted && !node.isConnected) {
      stop();
      return;
    }
    if (pointer && Math.abs(event.clientX - pointer[0]) < POINTER_JITTER_PX && Math.abs(event.clientY - pointer[1]) < POINTER_JITTER_PX) {
      return;
    }
    pointer = [event.clientX, event.clientY];
    kick();
  };
  const onPress = (event: Event) => {
    pressed = event.type === 'pointerdown';
    sync();
  };
  const onFocus = (event: FocusEvent) => {
    const target = event.type === 'focusin' ? event.target : null;
    field = target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement ? target : null;
    kick();
  };

  const watcher = globalThis.IntersectionObserver ? new IntersectionObserver(([entry]) => ((onScreen = entry.isIntersecting), sync())) : null;
  watcher?.observe(node.ownerSVGElement ?? node);

  const presses = ['pointerdown', 'pointerup', 'pointercancel'] as const;
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pointermove', onMove, { passive: true });
  presses.forEach((type) => window.addEventListener(type, onPress, { passive: true }));
  window.addEventListener('focusin', onFocus);
  window.addEventListener('focusout', onFocus);

  const stop = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    watcher?.disconnect();
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pointermove', onMove);
    presses.forEach((type) => window.removeEventListener(type, onPress));
    window.removeEventListener('focusin', onFocus);
    window.removeEventListener('focusout', onFocus);
  };

  sync();

  return stop;
}
