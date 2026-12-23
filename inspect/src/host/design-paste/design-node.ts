export type Decl = [property: string, value: string];

export enum NodeKind {
  Box = 'box',
  Text = 'text',
  Vector = 'vector'
}

export enum GradientKind {
  Linear = 'linearGradient',
  Radial = 'radialGradient'
}

export type GradientStop = { offset: number; colour: string; opacity?: number };
export type SvgGradient = { kind: GradientKind; attributes: [name: string, value: string][]; stops: GradientStop[] };

export type SvgArt = { width: number; height: number; path: string; fill: string | SvgGradient; evenOdd: boolean; stroke?: { colour: string; width: number; round?: boolean; dash?: string } };

export type BoxNode = { kind: NodeKind.Box; name?: string; decls: Decl[]; children: DesignNode[] };
export type TextNode = { kind: NodeKind.Text; name?: string; decls: Decl[]; text: string };
export type VectorNode = { kind: NodeKind.Vector; name?: string; decls: Decl[]; art: SvgArt };

export type DesignNode = BoxNode | TextNode | VectorNode;
