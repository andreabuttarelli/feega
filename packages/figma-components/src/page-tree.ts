import type { WidthClass } from './screens';
import type { Decl, InstanceNode, VectorNode } from './tree';

export enum PageKind {
  Element = 'element',
  Text = 'text',
  Image = 'image',
  Vector = 'vector',
  Instance = 'instance'
}

export type PageNode = {
  kind: PageKind;
  tag: string;
  name: string;
  key: string;
  decls: Decl[];
  media: Partial<Record<WidthClass, Decl[]>>;
  children: PageNode[];
  text?: string;
  src?: string;
  instance?: InstanceNode;
  vector?: VectorNode;
};

export type PageDoc = { name: string; slug: string; root: PageNode; classes: WidthClass[]; warnings: string[] };

export const REMOVED = 'unset';

export const literalOf = (decls: Decl[], property: string): string | undefined => decls.find(([name]) => name === property)?.[1].literal;
