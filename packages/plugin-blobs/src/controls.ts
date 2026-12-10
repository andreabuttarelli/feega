import { Control, type UiNode } from '@feega/plugin-api/protocol';
import { ANGLE_RANGE, Animation, BLUR_RANGE, GradientKind, IRREGULARITY_RANGE, POINTS_RANGE, SPEED_RANGE, shuffled, type Blob } from './blob';

export const SHUFFLE = 'shuffle';
export const POINTS = 'points';
export const IRREGULARITY = 'irregularity';
export const GRADIENT = 'gradient';
export const STOPS = 'stops';
export const COLOUR = 'colour';
export const ANGLE = 'angle';
export const ANIMATION = 'animation';
export const SPEED = 'speed';
export const BLUR = 'blur';

type Value = string | number | boolean;

type Change = (blob: Blob, value: Value, random: () => number) => Blob;

const MIDDLE_COLOUR = '#ffd166';
const THREE_STOPS = 3;
const TWO_STOPS = 2;

const SLIDER_STEP = 1;

const label = (text: string): UiNode => ({ type: Control.Note, text });

const slider = (id: string, text: string, range: { min: number; max: number }, value: number): UiNode => ({ type: Control.Slider, id, label: text, min: range.min, max: range.max, step: SLIDER_STEP, value });

const choice = (id: string, text: string, value: string, options: string[]): UiNode => ({ type: Control.Select, id, label: text, value, options: options.map((option) => ({ value: option, label: option[0].toUpperCase() + option.slice(1) })) });

const colourId = (index: number) => `${COLOUR}${index + 1}`;

const withColour = (blob: Blob, index: number, value: string): Blob => ({ ...blob, colors: blob.colors.map((color, i) => (i === index ? value : color)) });

const withStops = (blob: Blob, count: number): Blob => {
  const [first, ...rest] = blob.colors;
  const last = rest[rest.length - 1];
  return { ...blob, colors: count === THREE_STOPS ? [first, MIDDLE_COLOUR, last] : [first, last] };
};

const clamped = (value: Value, range: { min: number; max: number }) => Math.min(range.max, Math.max(range.min, Math.round(Number(value))));

const COLOUR_INDEXES = [0, 1, 2];

const CHANGES: Record<string, Change> = {
  [SHUFFLE]: (blob, _, random) => shuffled(blob, random),
  [POINTS]: (blob, value) => ({ ...blob, points: clamped(value, POINTS_RANGE) }),
  [IRREGULARITY]: (blob, value) => ({ ...blob, irregularity: clamped(value, IRREGULARITY_RANGE) }),
  [GRADIENT]: (blob, value) => ({ ...blob, gradient: value as GradientKind }),
  [STOPS]: (blob, value) => withStops(blob, Number(value)),
  [ANGLE]: (blob, value) => ({ ...blob, angle: clamped(value, ANGLE_RANGE) }),
  [ANIMATION]: (blob, value) => ({ ...blob, animation: value as Animation }),
  [SPEED]: (blob, value) => ({ ...blob, speed: clamped(value, SPEED_RANGE) }),
  [BLUR]: (blob, value) => ({ ...blob, blur: clamped(value, BLUR_RANGE) }),
  ...Object.fromEntries(COLOUR_INDEXES.map((index): [string, Change] => [colourId(index), (blob, value) => (index < blob.colors.length ? withColour(blob, index, String(value)) : blob)]))
};

export const changeOf = (blob: Blob, id: string, value: Value, random: () => number): Blob | null => CHANGES[id]?.(blob, value, random) ?? null;

export function treeOf(blob: Blob): UiNode[] {
  const moving = blob.animation !== Animation.None;
  return [
    label('Shape'),
    { type: Control.Button, id: SHUFFLE, label: 'Shuffle' },
    slider(POINTS, 'Points', POINTS_RANGE, blob.points),
    slider(IRREGULARITY, 'Irregularity', IRREGULARITY_RANGE, blob.irregularity),
    label('Gradient'),
    choice(GRADIENT, 'Type', blob.gradient, Object.values(GradientKind)),
    choice(STOPS, 'Colours', String(blob.colors.length), [String(TWO_STOPS), String(THREE_STOPS)]),
    ...blob.colors.map((color, index): UiNode => ({ type: Control.Colour, id: colourId(index), label: `Colour ${index + 1}`, value: color })),
    slider(ANGLE, 'Angle', ANGLE_RANGE, blob.angle),
    label('Animation'),
    choice(ANIMATION, 'Motion', blob.animation, Object.values(Animation)),
    ...(moving ? [slider(SPEED, 'Speed', SPEED_RANGE, blob.speed)] : []),
    label('Effects'),
    slider(BLUR, 'Blur', BLUR_RANGE, blob.blur)
  ];
}
