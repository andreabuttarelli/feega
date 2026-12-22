import { Control, type UiNode } from '@feega/plugin-api/protocol';

export const MARKER = 'data-feega-shader';

export type Values = Record<string, string>;

type Attribute = { name: string; value: string };

type Knob = { id: string; label: string; fallback: string; range?: { min: number; max: number; step: number }; options?: { value: string; label: string }[] };

const LOOKS = [
  { value: 'orb', label: 'Planet' },
  { value: 'sun', label: 'Sunset' },
  { value: 'wave', label: 'Contours' },
  { value: 'bloom', label: 'Flower' },
  { value: 'ribbon', label: 'Ribbons' },
  { value: 'mosaic', label: 'Tiles' }
];

const KNOBS: Knob[] = [
  { id: MARKER, label: 'Picture', fallback: 'orb', options: LOOKS },
  { id: 'data-speed', label: 'Speed', fallback: '1', range: { min: 0, max: 3, step: 0.1 } },
  { id: 'data-scale', label: 'Size', fallback: '1', range: { min: 0.4, max: 2, step: 0.05 } },
  { id: 'data-colour-1', label: 'Ground', fallback: '#000000' },
  { id: 'data-colour-2', label: 'Colour 1', fallback: '#1f5bff' },
  { id: 'data-colour-3', label: 'Colour 2', fallback: '#ff5100' },
  { id: 'data-colour-4', label: 'Light', fallback: '#ffffff' }
];

export function valuesOf(attributes: Attribute[]): Values | null {
  const found = Object.fromEntries(attributes.map(({ name, value }) => [name, value]));

  return MARKER in found ? Object.fromEntries(KNOBS.map(({ id, fallback }) => [id, found[id] ?? fallback])) : null;
}

export const isKnob = (id: string): boolean => KNOBS.some((knob) => knob.id === id);

function nodeOf({ id, label, range, options }: Knob, value: string): UiNode {
  if (options) {
    return { type: Control.Select, id, label, value, options };
  }

  return range ? { type: Control.Slider, id, label, ...range, value: Number(value) } : { type: Control.Colour, id, label, value };
}

export const treeOf = (values: Values): UiNode[] => KNOBS.map((knob) => nodeOf(knob, values[knob.id]));
