import { colourOf } from '@feega/live-edit/token-colour';
import { Kind } from '@feega/live-edit/design-kind';
import type { DesignItem } from '../messages';
import { paintValue } from './css-value';

export enum Layout {
  Cards = 'cards',
  Rows = 'rows'
}

type Look = { layout: Layout; text: string; style: (item: DesignItem, value: string, height: number) => string };

const SAMPLE_TEXT = 'Aa';
const MIN_SAMPLE_PX = 12;
const MAX_SAMPLE_PX = 32;
const NO_STYLE = () => '';
const OPAQUE_HEX = /^#[0-9a-f]{6}(ff)?$/i;
const CHECKERBOARD = 'repeating-conic-gradient(#808080 0 25%,#c8c8c8 0 50%) 0 0/12px 12px';
export const CARD_SWATCH_PX = 72;
export const EDITOR_SWATCH_PX = 88;

const isTranslucent = (value: string) => {
  const hex = colourOf(value);

  return hex !== null && !OPAQUE_HEX.test(hex);
};

const UNRESOLVED = /^var\(/i;

const swatch = (_: DesignItem, value: string, height: number) => {
  if (UNRESOLVED.test(value)) {
    return `box-sizing:border-box;width:100%;height:${height}px;border:1px dashed #808080;background:${CHECKERBOARD}`;
  }

  const fill = isTranslucent(value) ? `linear-gradient(${value},${value}),${CHECKERBOARD}` : value;

  return `width:100%;height:${height}px;background:${fill}`;
};

const part = (item: DesignItem, name: string) => paintValue(item.parts?.[name] ?? '');
const sized = (size: string) => `font-size:clamp(${MIN_SAMPLE_PX}px,${size},${MAX_SAMPLE_PX}px)`;

const typeStyle = (item: DesignItem, value: string) => {
  const size = part(item, 'size');
  const weight = part(item, 'weight');
  const leading = part(item, 'leading');

  return [size ? sized(size) : '', weight ? `font-weight:${weight}` : '', leading ? `line-height:${leading}` : ''].filter(Boolean).join(';') || `font:${value}`;
};

const LOOKS: Record<Kind, Look> = {
  [Kind.Colour]: { layout: Layout.Cards, text: '', style: swatch },
  [Kind.Radius]: { layout: Layout.Cards, text: '', style: (_, value) => `border-radius:${value}` },
  [Kind.Shadow]: { layout: Layout.Cards, text: '', style: (_, value) => `box-shadow:${value}` },
  [Kind.Spacing]: { layout: Layout.Cards, text: '', style: (_, value) => `width:${value}` },
  [Kind.Font]: { layout: Layout.Rows, text: SAMPLE_TEXT, style: (_, value) => `font-family:${value}` },
  [Kind.Size]: { layout: Layout.Rows, text: SAMPLE_TEXT, style: (_, value) => sized(value) },
  [Kind.TextStyle]: { layout: Layout.Rows, text: SAMPLE_TEXT, style: typeStyle },
  [Kind.Other]: { layout: Layout.Rows, text: '', style: NO_STYLE }
};

export const layoutOf = (kind: Kind) => LOOKS[kind].layout;

export const sampleTextOf = (kind: Kind) => LOOKS[kind].text;

export const sampleStyleOf = (item: DesignItem, value: string, height: number) => LOOKS[item.kind].style(item, paintValue(value), height);
