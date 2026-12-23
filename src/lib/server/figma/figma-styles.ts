import type { Outline } from './figma-outline';

type Rgba = { r: number; g: number; b: number; a?: number };
type Paint = { type?: string; visible?: boolean; opacity?: number; color?: Rgba };
type StyleNode = { fills?: Paint[]; effects?: unknown[]; style?: { fontFamily?: string; fontSize?: number } };
type StyleNodes = { nodes?: Record<string, { document?: StyleNode } | null> };
type StyleMeta = { name: string; styleType: string };

const OPAQUE = 1;

function fillOf(node: StyleNode): Rgba | null {
  const paint = node.fills?.find((p) => p.type === 'SOLID' && p.visible !== false && p.color);
  if (!paint?.color) {
    return null;
  }

  return { ...paint.color, a: (paint.color.a ?? OPAQUE) * (paint.opacity ?? OPAQUE) };
}

const STYLE_SECTIONS: Record<string, { section: string; row: (name: string, node: StyleNode) => Record<string, unknown> | null }> = {
  FILL: { section: 'colors', row: (name, node) => (fillOf(node) ? { name, value: fillOf(node) } : null) },
  TEXT: { section: 'typography', row: (name, node) => (node.style ? { name, font_family: node.style.fontFamily, font_size: node.style.fontSize } : null) },
  EFFECT: { section: 'shadows', row: (name, node) => (node.effects?.length ? { name, shadows: node.effects } : null) }
};

function sectionsOf(styles: Record<string, StyleMeta>, nodes: NonNullable<StyleNodes['nodes']>): Record<string, Record<string, unknown>[]> {
  const out: Record<string, Record<string, unknown>[]> = {};
  for (const [id, { name, styleType }] of Object.entries(styles)) {
    const rule = STYLE_SECTIONS[styleType];
    const node = nodes[id]?.document;
    const row = rule && node ? rule.row(name, node) : null;
    if (row) {
      (out[rule.section] ??= []).push(row);
    }
  }

  return out;
}


export function stylesOf(outline: Outline, nodes: unknown): Record<string, Record<string, unknown>[]> {
  const found = (typeof nodes === 'object' && nodes !== null ? (nodes as StyleNodes).nodes : undefined) ?? {};

  return sectionsOf(outline.maps.styles as Record<string, StyleMeta>, found);
}
