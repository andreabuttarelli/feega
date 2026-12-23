import type { DiffRow, Kind, Skipped } from '@feega/live-edit/import-kinds';
import type { PropLink } from '@feega/figma-components/emit-shared';
import type { Proposal } from '@feega/figma-components/match';
import type { ScreenMode } from '@feega/figma-components/page-plan';

export enum FigmaStep {
  SignedOut = 'signed-out',
  Disconnected = 'disconnected',
  Connected = 'connected',
  Diff = 'diff',
  Applied = 'applied'
}

export type ShownVariant = { label: string; html: string };

export type MapRow = { from: string; label: string; options: string[]; link: PropLink; uncertain: boolean };

export type ComponentRow = {
  id: string;
  name: string;
  variants: number;
  css: string;
  shown: ShownVariant[];
  states: string[];
  warnings: string[];
  action: Proposal;
  target: string | null;
  mapping: MapRow[];
  confirmed: boolean;
};

export type LinkTarget = { file: string; name: string; props: { key: string; options: string[] }[] | null };

export type ImageReport = { saved: number; folder: string; failed: { layer: string; reason: string }[] };

export type ScreenRow = { id: string; name: string; sizes: string[]; mode: ScreenMode; warnings: string[] };

export type ComponentsView = { rows: ComponentRow[]; screens?: ScreenRow[]; targets: LinkTarget[]; images: ImageReport; unsupported?: string; error?: string };

export type FigmaView = {
  step: FigmaStep;
  team: string | null;
  connectedBy: string | null;
  canManage: boolean;
  stamp?: number;
  rows?: DiffRow[];
  components?: ComponentsView;
  note?: string;
  error?: string;
  applied?: { count: number; components?: number; kinds: Kind[]; skipped: Skipped[]; created?: string | null; arrived?: ComponentRow[] };
};

export const keyOf = (row: { name: string; mode?: string }) => `${row.name}|${row.mode ?? ''}`;

export enum EditOp {
  Choose = 'choose',
  Map = 'map',
  Confirm = 'confirm',
  Screen = 'screen'
}

export type PickEdit = { op: EditOp.Choose; action: Proposal; target?: string } | { op: EditOp.Map; link: PropLink } | { op: EditOp.Confirm }
  | { op: EditOp.Screen; id: string; mode: ScreenMode };
