export enum Kind {
  Color = 'color',
  Font = 'font',
  Size = 'size',
  Radius = 'radius',
  Spacing = 'spacing',
  Shadow = 'shadow'
}

export type ImportToken = { name: string; kind: Kind; value: string; mode?: string };

export enum DiffAction {
  Add = 'add',
  Update = 'update',
  Skip = 'skip'
}

export type DiffRow = { name: string; kind: Kind; mode?: string; figma: string; code: string | null; action: DiffAction };

export type ImportRow = { name: string; value: string; mode?: string };

export type Skipped = { name: string; mode?: string; reason: string };
