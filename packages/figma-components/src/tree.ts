export enum PropKind {
  Variant = 'variant',
  Boolean = 'boolean',
  Text = 'text',
  Swap = 'swap'
}

export enum NodeKind {
  Box = 'box',
  Text = 'text',
  Vector = 'vector',
  Instance = 'instance',
  Slot = 'slot'
}

export type Value = { literal: string; ref?: string };

export type Decl = [property: string, value: Value];

export type PropDef = { key: string; label: string; kind: PropKind; options: string[]; fallback: string | boolean };

type Shared = { name: string; shownBy?: string };

export type ImageBy = { imageBy?: string };

export type BoxNode = Shared & ImageBy & { kind: NodeKind.Box; decls: Decl[]; children: DesignNode[] };

export type TextNode = Shared & { kind: NodeKind.Text; decls: Decl[]; text: string; textBy?: string };

export type VectorPath = { d: string; evenOdd: boolean; fill?: string; stroke?: { colour: string; width: number; round: boolean }; transform?: string; opacity?: number; clip?: { d: string; transform?: string }[] };

export type VectorNode = Shared & { kind: NodeKind.Vector; decls: Decl[]; width: number; height: number; fill: string; paths: VectorPath[] };

export type InstanceNode = Shared & { kind: NodeKind.Instance; decls: Decl[]; componentId: string; props: Record<string, string | boolean>; swaps: Record<string, string> };

export type SlotNode = Shared & { kind: NodeKind.Slot; prop: string };

export type DesignNode = BoxNode | TextNode | VectorNode | InstanceNode | SlotNode;

export type Variant = { values: Record<string, string>; root: BoxNode; sourceId?: string };

export type DesignComponent = {
  id: string;
  name: string;
  description: string;
  props: PropDef[];
  variants: Variant[];
  warnings: string[];
};

export type DesignFile = { components: DesignComponent[]; warnings: string[] };
