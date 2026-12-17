import type { AvatarFaceSpec } from './avatar-faces';

export type MorphBlob = { kind: 'blob'; x: number; y: number; w: number; h: number; tilt: number };
export type MorphArc = { kind: 'arc'; x: number; y: number; w: number; h: number; weight: number; bend: number };
export type MorphFeature = MorphBlob | MorphArc;
export type MorphSpec = { yaw: number; roll: number; features: MorphFeature[] };

type MorphPair = { a: MorphFeature; b: MorphFeature };

export type MorphPlan = { from: { yaw: number; roll: number }; to: { yaw: number; roll: number }; pairs: MorphPair[] };

const DEFAULT_WEIGHT = 3;
const ARC_CONTROL = 1.1;
const DECIMALS = 1000;
const NEAR_EPSILON = 1e-9;

export const MORPH_MS = 620;

export function toMorphSpec(spec: AvatarFaceSpec): MorphSpec {
  return {
    yaw: spec.yaw,
    roll: spec.roll,
    features: spec.features.map((f): MorphFeature => {
      if (f.kind === 'dot') {
        return { kind: 'blob', x: f.x, y: f.y, w: f.r * 2, h: f.r * 2, tilt: 0 };
      }
      if (f.kind === 'capsule') {
        return { kind: 'blob', x: f.x, y: f.y, w: f.w, h: f.h, tilt: f.tilt ?? 0 };
      }

      return { kind: 'arc', x: f.x, y: f.y, w: f.w, h: f.h, weight: f.weight ?? DEFAULT_WEIGHT, bend: f.up ? 1 : -1 };
    })
  };
}

export function morphArcPath(f: { w: number; h: number; bend: number }): string {
  const x = f.w / 2;
  const ey = (f.bend * f.h) / 2;
  const cy = -f.bend * ARC_CONTROL * f.h;
  const r = (n: number) => Math.round(n * DECIMALS) / DECIMALS;

  return `M ${r(-x)} ${r(ey)} Q 0 ${r(cy)} ${r(x)} ${r(ey)}`;
}

export function easeInOutExpo(t: number): number {
  if (t <= 0) {
    return 0;
  }
  if (t >= 1) {
    return 1;
  }

  return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
}

const phantomOf = (f: MorphFeature): MorphFeature => (f.kind === 'blob' ? { kind: 'blob', x: f.x, y: f.y, w: 0, h: 0, tilt: f.tilt } : { kind: 'arc', x: f.x, y: f.y, w: 0, h: 0, weight: 0, bend: f.bend });

export function planMorph(from: MorphSpec, to: MorphSpec): MorphPlan {
  const pairs: MorphPair[] = [];
  for (const kind of ['blob', 'arc'] as const) {
    const a = from.features.filter((f) => f.kind === kind);
    const b = to.features.filter((f) => f.kind === kind);
    const used = new Array(a.length).fill(false);
    for (const target of b) {
      let best = -1;
      let bestDistance = Infinity;
      for (let i = 0; i < a.length; i++) {
        if (used[i]) {
          continue;
        }
        const distance = Math.hypot(a[i].x - target.x, a[i].y - target.y);
        if (distance < bestDistance - NEAR_EPSILON) {
          bestDistance = distance;
          best = i;
        }
      }
      if (best < 0) {
        pairs.push({ a: phantomOf(target), b: target });
        continue;
      }
      used[best] = true;
      pairs.push({ a: a[best], b: target });
    }
    for (let i = 0; i < a.length; i++) {
      if (!used[i]) {
        pairs.push({ a: a[i], b: phantomOf(a[i]) });
      }
    }
  }

  return { from: { yaw: from.yaw, roll: from.roll }, to: { yaw: to.yaw, roll: to.roll }, pairs };
}

export function createMorphFrame(plan: MorphPlan): MorphSpec {
  return {
    yaw: plan.from.yaw,
    roll: plan.from.roll,
    features: plan.pairs.map(({ a }) => (a.kind === 'blob' ? { kind: 'blob', x: a.x, y: a.y, w: a.w, h: a.h, tilt: a.tilt } : { kind: 'arc', x: a.x, y: a.y, w: a.w, h: a.h, weight: a.weight, bend: a.bend }))
  };
}

const lerp = (a: number, b: number, t: number) => (1 - t) * a + t * b;

export function applyMorph(plan: MorphPlan, t: number, out: MorphSpec): void {
  out.yaw = lerp(plan.from.yaw, plan.to.yaw, t);
  out.roll = lerp(plan.from.roll, plan.to.roll, t);
  for (let i = 0; i < plan.pairs.length; i++) {
    const { a, b } = plan.pairs[i];
    const f = out.features[i];
    f.x = lerp(a.x, b.x, t);
    f.y = lerp(a.y, b.y, t);
    f.w = lerp(a.w, b.w, t);
    f.h = lerp(a.h, b.h, t);
    if (f.kind === 'blob') {
      f.tilt = lerp((a as MorphBlob).tilt, (b as MorphBlob).tilt, t);
      continue;
    }
    f.weight = lerp((a as MorphArc).weight, (b as MorphArc).weight, t);
    f.bend = lerp((a as MorphArc).bend, (b as MorphArc).bend, t);
  }
}
