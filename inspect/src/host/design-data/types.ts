import type { ImportToken } from '@feega/live-edit/import-kinds';
import type { DesignTool } from '../design-tool';
import type { DesignSource, Download } from '../figma-components';

export enum DesignKind {
  Figma = 'figma',
  Penpot = 'penpot',
  Pencil = 'pencil'
}

export type DesignItem = {
  id: string;
  name: string;
  kind: string;
  width: number | null;
  height: number | null;
  text?: string;
  reusable?: boolean;
  children: DesignItem[];
};

export type ComponentInfo = { id: string; name: string; variants: string[] };

export type ScreenAsk = { id: string; ids: string[]; name: string };

export type SourcePick = { screens: ScreenAsk[]; components: string[] };

export type DesignData = {
  kind: DesignKind;
  tool: DesignTool;
  name: string;
  items: DesignItem[];
  components: () => ComponentInfo[];
  tokens: () => Promise<ImportToken[]>;
  picture: (id: string) => Promise<string | null>;
  source: (pick: SourcePick) => DesignSource;
  download?: Download;
  note?: string;
};

export class DesignRefusal extends Error {}
