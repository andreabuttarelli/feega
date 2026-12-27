import type { ComponentRow } from '../host/component-list';

export enum PickKind {
  Library = 'library',
  Component = 'component'
}

export type Placing = { kind: PickKind.Library; id: string; name: string } | { kind: PickKind.Component; row: ComponentRow; name: string };
