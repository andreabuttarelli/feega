import type { AvatarFace } from '../../../../inspect/src/agents/avatar-look';
import { AVATAR_FACE_SPECS, GAZE_ARC, GAZE_REACH_PX, cycleFaceAt, decalTransform } from '../../../../inspect/src/webview/avatar-faces';
import { BALL, PAD, VIEW, cellsFor, colorOf, fitTransform, outlineFor, shapeOf, textureOf } from '../../../faces/src';
import { MORPH_MS, applyMorph, createMorphFrame, easeInOutExpo, morphArcPath, planMorph, toMorphSpec, type MorphPlan, type MorphSpec } from '../../../../inspect/src/webview/avatar-morph';

export enum Tone {
  Orange = 'orange',
  Blue = 'blue',
  Neutral = 'neutral'
}

const TONE_FILL: Record<Tone, string> = { [Tone.Orange]: '#ff5100', [Tone.Blue]: '#2b5cff', [Tone.Neutral]: '#5f7794' };

const ROLE_TONE: Record<string, Tone> = { Colour: Tone.Orange, Type: Tone.Blue, Layout: Tone.Neutral };

const ROLE_FACE: Record<string, AvatarFace> = { Colour: 'wide', Type: 'visor', Layout: 'focus' };

const ROLE_SHAPE: Record<string, string> = { Colour: 'circle', Type: 'squircle', Layout: 'hexagon' };

const INK = '#ffffff';
const DRAWN_PX = 56;

const FALLBACK_FACE: AvatarFace = 'dot';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GAZE_EASE = 0.16;
const BIRTH = performance.now();

export const toneOf = (role: string) => ROLE_TONE[role] ?? Tone.Neutral;

const svgEl = (name: string, attrs: Record<string, string | number>) => {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, String(value));
  }

  return node;
};

const featureNode = (feature: MorphSpec['features'][number], yaw: number, gaze: readonly [number, number], ink: string) => {
  const tilt = feature.kind === 'blob' ? feature.tilt : 0;
  const group = svgEl('g', { transform: decalTransform(feature.x + yaw + gaze[0], feature.y + gaze[1], tilt) });
  if (feature.kind === 'blob') {
    group.append(svgEl('rect', { x: -feature.w / 2, y: -feature.h / 2, width: feature.w, height: feature.h, rx: Math.min(feature.w, feature.h) / 2, fill: ink }));

    return group;
  }
  group.append(svgEl('path', { d: morphArcPath(feature), fill: 'none', stroke: ink, 'stroke-width': feature.weight, 'stroke-linecap': 'round' }));

  return group;
};

const bodyNodes = (shape: string, color: string, seed: number): SVGElement[] => {
  const cells = cellsFor(DRAWN_PX);
  const clip = `new-project-${shape}-${seed}`;
  const cut = svgEl('clipPath', { id: clip });
  cut.append(svgEl('path', { d: outlineFor(shape) }));
  const grain = svgEl('g', { transform: `translate(${-PAD} ${-PAD}) scale(${VIEW / cells})` });
  grain.append(...textureOf(colorOf(color), cells, seed).shades.map((one) => svgEl('path', { d: one.path, fill: one.fill })));
  const clipped = svgEl('g', { 'clip-path': `url(#${clip})` });
  clipped.append(grain);

  return [cut, clipped];
};

export function agentAvatar(role: string): HTMLElement {
  const fill = TONE_FILL[toneOf(role)];
  const row = shapeOf(ROLE_SHAPE[role] ?? 'circle');
  const rest = ROLE_FACE[role] ?? FALLBACK_FACE;
  const host = document.createElement('span');
  const svg = svgEl('svg', { viewBox: `0 0 ${BALL} ${BALL}`, 'aria-hidden': 'true', overflow: 'visible' });
  const face = svgEl('g', { transform: fitTransform(row) });
  svg.append(...bodyNodes(row.id, fill, Object.keys(TONE_FILL).indexOf(toneOf(role))), face);
  host.append(svg);

  let shown: AvatarFace = rest;
  let spec = toMorphSpec(AVATAR_FACE_SPECS[rest]);
  let plan: MorphPlan | null = null;
  let tween: MorphSpec | null = null;
  let tweenStart = 0;
  const gaze = [0, 0];
  const pointer: [number, number] = [0, 0];
  let seen = false;

  const onPointer = (event: PointerEvent) => {
    pointer[0] = event.clientX;
    pointer[1] = event.clientY;
    seen = true;
  };
  document.addEventListener('pointermove', onPointer);

  const draw = (current: MorphSpec) => {
    face.replaceChildren();
    const roll = svgEl('g', { transform: `rotate(${current.roll} 20 20)` });
    roll.append(...current.features.map((feature) => featureNode(feature, current.yaw, [gaze[0], gaze[1]], INK)));
    face.append(roll);
  };

  const frame = (now: number) => {
    if (!host.isConnected) {
      document.removeEventListener('pointermove', onPointer);

      return;
    }
    const next = cycleFaceAt(rest, now - BIRTH);
    if (next !== shown) {
      plan = planMorph(tween ?? spec, toMorphSpec(AVATAR_FACE_SPECS[next]));
      tween = createMorphFrame(plan);
      tweenStart = now;
      spec = toMorphSpec(AVATAR_FACE_SPECS[next]);
      shown = next;
    }
    if (plan && tween) {
      const t = Math.min(1, (now - tweenStart) / MORPH_MS);
      applyMorph(plan, easeInOutExpo(t), tween);
      if (t === 1) {
        plan = null;
        tween = null;
      }
    }
    const box = svg.getBoundingClientRect();
    const targetX = seen ? GAZE_ARC * Math.tanh((pointer[0] - (box.left + box.width / 2)) / GAZE_REACH_PX) : 0;
    const targetY = seen ? GAZE_ARC * Math.tanh((pointer[1] - (box.top + box.height / 2)) / GAZE_REACH_PX) : 0;
    gaze[0] += (targetX - gaze[0]) * GAZE_EASE;
    gaze[1] += (targetY - gaze[1]) * GAZE_EASE;
    draw(tween ?? spec);
    requestAnimationFrame(frame);
  };

  draw(spec);
  requestAnimationFrame(frame);

  return host;
}
