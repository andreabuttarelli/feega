import { numberOf } from '@feega/live-edit/known-values';
import { Kind, type ImportToken } from '@feega/live-edit/import-kinds';
import { projectNameOf } from '@feega/live-edit/token-names';
import type { Effect, FigmaMessage, FigmaNode, Paint, Rgba } from './clipboard';

const BYTE = 255;
const HEX_DIGITS = 16;
const HEX_WIDTH = 2;
const OPAQUE = 1;
const ALPHA_DIGITS = 100;

const channel = (value: number) => Math.round(Math.max(0, Math.min(1, numberOf(value))) * BYTE);

function colourOf(colour: Rgba, opacity = OPAQUE): string {
  const alpha = Math.round(numberOf(colour.a ?? OPAQUE) * numberOf(opacity) * ALPHA_DIGITS) / ALPHA_DIGITS;
  if (alpha < OPAQUE) {
    return `rgba(${channel(colour.r)}, ${channel(colour.g)}, ${channel(colour.b)}, ${alpha})`;
  }

  return `#${[colour.r, colour.g, colour.b].map((value) => channel(value).toString(HEX_DIGITS).padStart(HEX_WIDTH, '0')).join('')}`;
}

const solidOf = (paints: Paint[] | undefined) => paints?.find((paint) => paint.type === 'SOLID' && paint.visible !== false && paint.color);

function shadowOf(effects: Effect[] | undefined): string | null {
  const layers = (effects ?? []).flatMap((effect) => {
    if (!effect.color || effect.visible === false || !/SHADOW$/.test(effect.type)) {
      return [];
    }
    const inset = effect.type === 'INNER_SHADOW' ? 'inset ' : '';

    return [`${inset}${numberOf(effect.offset?.x)}px ${numberOf(effect.offset?.y)}px ${numberOf(effect.radius)}px ${colourOf(effect.color)}`];
  });

  return layers.length ? layers.join(', ') : null;
}

function rowsOf(node: FigmaNode & { styleType?: string }): ImportToken[] {
  const name = String(node.name ?? '');
  const colour = solidOf(node.fillPaints);
  if (node.styleType === 'FILL' && colour?.color) {
    return [{ name: projectNameOf(Kind.Color, name), kind: Kind.Color, value: colourOf(colour.color, colour.opacity) }];
  }
  if (node.styleType === 'TEXT' && node.fontName?.family) {
    return [
      { name: projectNameOf(Kind.Font, name), kind: Kind.Font, value: String(node.fontName.family) },
      ...(numberOf(node.fontSize) ? [{ name: projectNameOf(Kind.Size, name), kind: Kind.Size, value: `${numberOf(node.fontSize)}px` }] : [])
    ];
  }
  const shadow = node.styleType === 'EFFECT' ? shadowOf(node.effects) : null;

  return shadow ? [{ name: projectNameOf(Kind.Shadow, name), kind: Kind.Shadow, value: shadow }] : [];
}

export function tokensOfPaste(message: FigmaMessage): ImportToken[] {
  const seen = new Set<string>();

  return message.nodes.flatMap((node) => rowsOf(node as FigmaNode & { styleType?: string })).filter(({ name }) => !seen.has(name) && seen.add(name));
}
