import { isHeadlessStep, keyNames, StepKind, type LoadedFlow, type Step, type StepBox, type Viewport } from '../host/flow-record';
import { parentOf } from './flow-branch';
import { stepKey, StepStatus, type Results } from './flow-status';

export type PlayStep = Pick<Step, 'kind' | 'label' | 'url' | 'box' | 'scroll' | 'value' | 'endpoint' | 'detail' | 'gesture'> & { picture: string | null; broken: boolean };

export type Played = { steps: PlayStep[]; shared: number };

export type Point = { x: number; y: number };

export type Scene = { start: number; approach: number; act: number; leave: number; end: number; from: Point; target: Point | null; box: StepBox | null; shift: number; typed: string | null; keys: string | null; drag: Point | null; presses: boolean };

export type Frame = { index: number; pointer: Point | null; down: boolean; ripple: number | null; ring: StepBox | null; typed: string | null; keys: string | null; leave: number };

export enum Motion {
  Full = 'full',
  Reduced = 'reduced'
}

export enum Seek {
  Start = 'start',
  Aim = 'aim'
}

const GLIDE_MS = 650;
const PRESS_MS = 250;
const RIPPLE_MS = 450;
const DRAG_MS = 900;
const TYPE_MS = 70;
const HOLD_MS = 600;
const PLAIN_MS = 900;
const CARD_MS = 1800;
const FADE_MS = 300;
const SCROLL_MS = 800;

const FIRST_POINT: Point = { x: 0.5, y: 0.5 };
const PRESSING = new Set<StepKind>([StepKind.Click, StepKind.Submit, StepKind.Input]);

export function playStepsOf(flows: LoadedFlow[], slug: string, results: Results): Played {
  const loaded = flows.find((one) => one.flow.slug === slug);
  if (!loaded) {
    return { steps: [], shared: 0 };
  }
  const played = (source: LoadedFlow, step: Step, index: number): PlayStep => ({ kind: step.kind, label: step.label, url: step.url, box: step.box, scroll: step.scroll, value: step.value, endpoint: step.endpoint, detail: step.detail, gesture: step.gesture, picture: source.images[step.image] ?? null, broken: results[stepKey(source.flow.slug, index)]?.status === StepStatus.Broken });
  const own = loaded.flow.steps.map((step, index) => played(loaded, step, index));
  const root = parentOf(loaded.flow, flows.map((one) => one.flow));
  if (!root) {
    return { steps: own, shared: 0 };
  }
  const parent = flows.find((one) => one.flow === root)!;
  const fork = loaded.flow.from!.step - 1;
  const before = root.steps.slice(0, fork).map((step, index) => played(parent, step, index));
  if (own[0] && !own[0].picture) {
    own[0] = { ...own[0], picture: parent.images[root.steps[fork]?.image] ?? null };
  }

  return { steps: [...before, ...own], shared: before.length };
}

function shiftsOf(steps: PlayStep[], viewport: Viewport): number[] {
  let url = '';
  let at = 0;

  return steps.map((step) => {
    if (isHeadlessStep(step)) {
      return 0;
    }
    if (step.url !== url) {
      url = step.url;
      at = 0;
    }
    if (step.kind !== StepKind.Scroll || step.scroll === undefined) {
      return 0;
    }
    const distance = step.scroll - at;
    at = step.scroll;

    return Math.max(-1, Math.min(1, distance / viewport.h));
  });
}

const CENTRE: Point = { x: 0.5, y: 0.5 };

function targetOf({ box, gesture, ...step }: PlayStep): Point | null {
  if (!box || !step.picture || isHeadlessStep(step)) {
    return null;
  }
  const at = (gesture?.type === 'drag' && gesture.from) || CENTRE;

  return { x: box.x + box.w * at.x, y: box.y + box.h * at.y };
}

const pressesOf = ({ kind, gesture }: PlayStep): boolean => (gesture ? gesture.type === 'drag' : PRESSING.has(kind));

const keysOf = ({ gesture }: PlayStep): string | null => (gesture?.type === 'key' ? keyNames(gesture.keys).join(' ') : null);

const dragOf = ({ gesture }: PlayStep, viewport: Viewport): Point | null => (gesture?.type === 'drag' ? { x: gesture.dx / viewport.w, y: gesture.dy / viewport.h } : null);

const moved = (from: Point, by: Point | null, share = 1): Point => (by ? { x: from.x + by.x * share, y: from.y + by.y * share } : from);

const typedOf = (step: PlayStep): string | null => (step.kind === StepKind.Input ? (step.value ?? null) : null);

function actOf(step: PlayStep, target: Point | null): number {
  if (isHeadlessStep(step)) {
    return CARD_MS;
  }
  if (!target) {
    return PLAIN_MS;
  }

  return PRESS_MS + (step.gesture?.type === 'drag' ? DRAG_MS : 0) + (typedOf(step)?.length ?? 0) * TYPE_MS + HOLD_MS;
}

export function scenesOf(steps: PlayStep[], viewport: Viewport): Scene[] {
  const shifts = shiftsOf(steps, viewport);
  const scenes: Scene[] = [];
  let from = FIRST_POINT;
  let start = 0;

  for (const [index, step] of steps.entries()) {
    const target = targetOf(step);
    const approach = target ? GLIDE_MS : 0;
    const act = actOf(step, target);
    const drag = dragOf(step, viewport);
    const shift = shifts[index];
    const moving = shift === 0 ? FADE_MS : SCROLL_MS;
    const leave = index === steps.length - 1 ? 0 : moving;
    const end = start + approach + act + leave;

    scenes.push({ start, approach, act, leave, end, from, target, box: target ? step.box : null, shift, typed: typedOf(step), keys: keysOf(step), drag, presses: pressesOf(step) });
    from = target ? moved(target, drag) : from;
    start = end;
  }

  return scenes;
}

export const durationOf = (scenes: Scene[]): number => scenes.at(-1)?.end ?? 0;

export const indexAt = (scenes: Scene[], time: number): number => Math.max(0, scenes.findLastIndex((scene) => scene.start <= time));

export const seekTime = (scenes: Scene[], index: number, seek: Seek): number => {
  const scene = scenes[Math.max(0, Math.min(scenes.length - 1, index))];
  if (!scene) {
    return 0;
  }

  return seek === Seek.Aim ? scene.start + scene.approach : scene.start;
};

export const advance = (scenes: Scene[], time: number, elapsed: number, speed: number): number => Math.min(durationOf(scenes), time + elapsed * speed);

const eased = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const share = (time: number, length: number): number => (length > 0 ? Math.max(0, Math.min(1, time / length)) : 0);

function pointerAt(scene: Scene, local: number, motion: Motion): Point | null {
  if (!scene.target) {
    return null;
  }
  if (motion === Motion.Reduced) {
    return scene.target;
  }
  if (scene.drag && local > scene.approach) {
    return moved(scene.target, scene.drag, eased(share(local - scene.approach - PRESS_MS, DRAG_MS)));
  }
  const k = eased(share(local, scene.approach));

  return { x: scene.from.x + (scene.target.x - scene.from.x) * k, y: scene.from.y + (scene.target.y - scene.from.y) * k };
}

export function frameAt(scenes: Scene[], time: number, motion = Motion.Full): Frame {
  const index = indexAt(scenes, time);
  const scene = scenes[index];
  if (!scene) {
    return { index: 0, pointer: null, down: false, ripple: null, ring: null, typed: null, keys: null, leave: 0 };
  }
  const local = time - scene.start;
  const acting = local - scene.approach;
  const pressed = scene.presses && scene.target !== null && acting > 0;
  const holding = PRESS_MS + (scene.drag ? DRAG_MS : 0);
  const typing = scene.typed !== null && acting >= PRESS_MS;

  return {
    index,
    pointer: pointerAt(scene, local, motion),
    down: pressed && acting < holding,
    ripple: pressed && acting < RIPPLE_MS && motion === Motion.Full ? acting / RIPPLE_MS : null,
    ring: acting >= 0 ? scene.box : null,
    typed: typing ? scene.typed!.slice(0, Math.floor((acting - PRESS_MS) / TYPE_MS)) : null,
    keys: acting >= 0 ? scene.keys : null,
    leave: motion === Motion.Full ? eased(share(acting - scene.act, scene.leave)) : 0
  };
}
