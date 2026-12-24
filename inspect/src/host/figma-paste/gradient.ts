import { GradientKind, type GradientStop, type SvgGradient } from '../design-paste/design-node';
import { numberOf } from '@feega/live-edit/known-values';
import type { Matrix, Paint, Rgba } from './clipboard';
import type { Vec } from './vector-network';

const LINEAR = 'GRADIENT_LINEAR';
const RADIAL = 'GRADIENT_RADIAL';
const HALF_TURN = 180;
const FULL_TURN = 360;
const PERCENT = 100;
const PERCENT_DIGITS = 10;
const PX_DIGITS = 100;
const CENTRE = 0.5;

type Point = { x: number; y: number };
type Colour = (c: Rgba, opacity: number) => string;

const rounded = (n: number, digits: number) => Math.round(numberOf(n) * digits) / digits;

function inverse(m: Matrix): (p: Point) => Point {
  const det = m.m00 * m.m11 - m.m01 * m.m10;
  const [a, b, c, d] = [m.m11 / det, -m.m01 / det, -m.m10 / det, m.m00 / det];
  return (p) => ({ x: a * (p.x - m.m02) + b * (p.y - m.m12), y: c * (p.x - m.m02) + d * (p.y - m.m12) });
}

function linear(paint: Paint, size: Vec, colour: Colour): string {
  const toBox = inverse(paint.transform!);
  const inPx = (p: Point) => ({ x: toBox(p).x * size.x, y: toBox(p).y * size.y });
  const [start, end] = [inPx({ x: 0, y: CENTRE }), inPx({ x: 1, y: CENTRE })];
  const angle = (Math.round((Math.atan2(end.x - start.x, start.y - end.y) * HALF_TURN) / Math.PI) + FULL_TURN) % FULL_TURN;
  const radians = (angle * Math.PI) / HALF_TURN;
  const along = { x: Math.sin(radians), y: -Math.cos(radians) };
  const length = Math.abs(size.x * along.x) + Math.abs(size.y * along.y);
  const offset = (p: Point) => ((p.x - size.x / 2) * along.x + (p.y - size.y / 2) * along.y + length / 2) / length;
  const stops = (paint.stops ?? []).map((s) => {
    const at = { x: start.x + (end.x - start.x) * s.position, y: start.y + (end.y - start.y) * s.position };
    return `${colour(s.color, paint.opacity ?? 1)} ${rounded(offset(at) * PERCENT, PERCENT_DIGITS)}%`;
  });
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`;
}

function radial(paint: Paint, size: Vec, colour: Colour): string {
  const toBox = inverse(paint.transform!);
  const centre = toBox({ x: CENTRE, y: CENTRE });
  const reach = (p: Point) => Math.hypot((toBox(p).x - centre.x) * size.x, (toBox(p).y - centre.y) * size.y);
  const [rx, ry] = [reach({ x: 1, y: CENTRE }), reach({ x: CENTRE, y: 1 })].map((r) => rounded(r, PX_DIGITS));
  const stops = (paint.stops ?? []).map((s) => `${colour(s.color, paint.opacity ?? 1)} ${rounded(s.position * PERCENT, PERCENT_DIGITS)}%`);
  return `radial-gradient(${rx}px ${ry}px at ${rounded(centre.x * size.x, PX_DIGITS)}px ${rounded(centre.y * size.y, PX_DIGITS)}px, ${stops.join(', ')})`;
}

type Hex = (c: Rgba) => string;

function stopsOf(paint: Paint, hex: Hex): GradientStop[] {
  return (paint.stops ?? []).map((s) => ({ offset: rounded(s.position, PX_DIGITS), colour: hex(s.color), opacity: rounded(s.color.a * (paint.opacity ?? 1), PX_DIGITS) }));
}

function svgLinear(paint: Paint, size: Vec, hex: Hex): SvgGradient {
  const toBox = inverse(paint.transform!);
  const [start, end] = [toBox({ x: 0, y: CENTRE }), toBox({ x: 1, y: CENTRE })].map((p) => ({ x: rounded(p.x * size.x, PX_DIGITS), y: rounded(p.y * size.y, PX_DIGITS) }));
  const attributes: [string, string][] = [['gradientUnits', 'userSpaceOnUse'], ['x1', String(start.x)], ['y1', String(start.y)], ['x2', String(end.x)], ['y2', String(end.y)]];
  return { kind: GradientKind.Linear, attributes, stops: stopsOf(paint, hex) };
}

function svgRadial(paint: Paint, size: Vec, hex: Hex): SvgGradient {
  const toBox = inverse(paint.transform!);
  const centre = toBox({ x: CENTRE, y: CENTRE });
  const reach = (p: Point) => Math.hypot((toBox(p).x - centre.x) * size.x, (toBox(p).y - centre.y) * size.y);
  const [rx, ry] = [reach({ x: 1, y: CENTRE }), reach({ x: CENTRE, y: 1 })];
  const [cx, cy] = [rounded(centre.x * size.x, PX_DIGITS), rounded(centre.y * size.y, PX_DIGITS)];
  const squash = rx ? rounded(ry / rx, PX_DIGITS) : 1;
  const attributes: [string, string][] = [['gradientUnits', 'userSpaceOnUse'], ['cx', String(cx)], ['cy', String(cy)], ['r', String(rounded(rx, PX_DIGITS))], ['gradientTransform', `translate(${cx} ${cy}) scale(1 ${squash}) translate(${-cx} ${-cy})`]];
  return { kind: GradientKind.Radial, attributes, stops: stopsOf(paint, hex) };
}

const SVG_GRADIENTS: Record<string, (paint: Paint, size: Vec, hex: Hex) => SvgGradient> = { [LINEAR]: svgLinear, [RADIAL]: svgRadial };

export const svgGradientOf = (paint: Paint, size: Vec, hex: Hex) => SVG_GRADIENTS[paint.type](paint, size, hex);

const GRADIENTS: Record<string, (paint: Paint, size: Vec, colour: Colour) => string> = { [LINEAR]: linear, [RADIAL]: radial };

export const isGradient = (paint: Paint) => paint.type in GRADIENTS && Boolean(paint.transform && paint.stops?.length);

export const gradientOf = (paint: Paint, size: Vec, colour: Colour) => GRADIENTS[paint.type](paint, size, colour);
