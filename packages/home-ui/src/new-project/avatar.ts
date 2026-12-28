import { BALL, FACES, PAD, VIEW, bringAlive, cellsFor, colorOf, decalTransform, fitTransform, morphArcPath, outlineFor, shapeOf, textureOf, toMorphSpec, type MorphSpec } from '../../../faces/src';

export enum Tone {
  Orange = 'orange',
  Blue = 'blue',
  Neutral = 'neutral'
}

const TONE_FILL: Record<Tone, string> = { [Tone.Orange]: '#ff5100', [Tone.Blue]: '#2b5cff', [Tone.Neutral]: '#5f7794' };

const ROLE_TONE: Record<string, Tone> = { Colour: Tone.Orange, Type: Tone.Blue, Layout: Tone.Neutral };

const ROLE_FACE: Record<string, string> = { Colour: 'wide', Type: 'visor', Layout: 'focus' };

const ROLE_SHAPE: Record<string, string> = { Colour: 'circle', Type: 'squircle', Layout: 'hexagon' };

const INK = '#ffffff';
const DRAWN_PX = 56;

const FALLBACK_FACE = 'dot';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const toneOf = (role: string) => ROLE_TONE[role] ?? Tone.Neutral;

const svgEl = (name: string, attrs: Record<string, string | number>) => {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, String(value));
  }

  return node;
};

const featureNode = (feature: MorphSpec['features'][number], yaw: number, ink: string) => {
  const tilt = feature.kind === 'blob' ? feature.tilt : 0;
  const group = svgEl('g', { transform: decalTransform(feature.x + yaw, feature.y, tilt) });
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
  const fit = svgEl('g', { transform: fitTransform(row) });
  const face = svgEl('g', { style: 'transform-box: view-box; transform-origin: 20px 20px' }) as SVGGElement;
  fit.append(face);
  svg.append(...bodyNodes(row.id, fill, Object.keys(TONE_FILL).indexOf(toneOf(role))), fit);
  host.append(svg);

  const draw = (current: MorphSpec) => {
    const roll = svgEl('g', { transform: `rotate(${current.roll} 20 20)` });
    roll.append(...current.features.map((feature) => featureNode(feature, current.yaw, INK)));
    face.replaceChildren(roll);
  };

  draw(toMorphSpec(FACES[rest]));
  bringAlive(face, rest, (pose) => draw(pose.spec));

  return host;
}
