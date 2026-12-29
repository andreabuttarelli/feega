import { hexColour } from '@feega/figma-components/safe';
import { NodeKind, type DesignNode } from '@feega/figma-components/tree';
import { NodeKind as DrawnKind, type DesignNode as DrawnNode, type VectorNode as DrawnVector } from './design-node';

const CURRENT_COLOUR = 'currentColor';
const UNFILLED = 'none';
const TRANSLUCENT = /^rgba\((\d{1,3}), (\d{1,3}), (\d{1,3}), ([\d.]+)\)$/;
const HEX_RADIX = 16;
const HEX_DIGITS = 2;
const CHANNEL_MAX = 255;
type Paint = { hex: string; alpha: number | undefined };

function paintOf(value: string): Paint | null {
  const hex = hexColour(value);
  if (hex) {
    return { hex, alpha: undefined };
  }

  const match = TRANSLUCENT.exec(value);
  const channels = match ? match.slice(1, 4).map(Number) : [];
  if (!match || channels.some((channel) => channel > CHANNEL_MAX)) {
    return null;
  }

  return { hex: `#${channels.map((channel) => channel.toString(HEX_RADIX).padStart(HEX_DIGITS, '0')).join('')}`, alpha: Math.min(1, Number(match[4])) };
}

function vectorOf(node: DrawnVector, warnings: string[]): DesignNode {
  const { art } = node;
  const unfilled = art.fill === UNFILLED;
  const paint = typeof art.fill === 'string' ? paintOf(art.fill) : null;
  const stroke = art.stroke && paintOf(art.stroke.colour);
  const alpha = paint?.alpha ?? stroke?.alpha;
  if (typeof art.fill !== 'string') {
    warnings.push(`"${node.name}" has a gradient fill, drawn in the current colour`);
  }

  return {
    kind: NodeKind.Vector,
    name: node.name ?? '',
    decls: node.decls.map(([property, literal]) => [property, { literal }]),
    width: art.width,
    height: art.height,
    fill: unfilled ? UNFILLED : (paint?.hex ?? CURRENT_COLOUR),
    paths: [{ d: art.path, evenOdd: art.evenOdd, ...(alpha !== undefined && { opacity: alpha }), ...(art.stroke && stroke && { stroke: { colour: stroke.hex, width: art.stroke.width, round: art.stroke.round === true } }) }]
  };
}

export function nodeOf(node: DrawnNode, warnings: string[]): DesignNode {
  if (node.kind === DrawnKind.Vector) {
    return vectorOf(node, warnings);
  }

  const decls = node.decls.map(([property, literal]): [string, { literal: string }] => [property, { literal }]);
  if (node.kind === DrawnKind.Text) {
    return { kind: NodeKind.Text, name: node.name ?? '', decls, text: node.text };
  }

  return { kind: NodeKind.Box, name: node.name ?? '', decls, children: node.children.map((child) => nodeOf(child, warnings)) };
}

