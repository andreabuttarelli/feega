import type { FigmaColor, FigmaPaint } from './figma-file';
import type { Value } from './tree';

const BYTE = 255;
const ALPHA_OPAQUE = 0.999;

export const px = (value: number) => `${Math.round(value * 100) / 100}px`;

export const plain = (literal: string): Value => ({ literal });

export function colour({ r, g, b, a = 1 }: FigmaColor, opacity = 1): string {
  const alpha = a * opacity;
  const hex = [r, g, b].map((channel) => Math.round(channel * BYTE).toString(16).padStart(2, '0')).join('');
  if (alpha >= ALPHA_OPAQUE) {
    return `#${hex}`;
  }

  const [red, green, blue] = [r, g, b].map((channel) => Math.round(channel * BYTE));

  return `rgba(${red}, ${green}, ${blue}, ${Math.round(alpha * 100) / 100})`;
}

export function solid(paints: FigmaPaint[] | undefined): FigmaPaint | undefined {
  return paints?.find((paint) => paint.type === 'SOLID' && paint.visible !== false && paint.color);
}
