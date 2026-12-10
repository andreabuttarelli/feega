import { DiffAction, Kind, type DiffRow } from '@feega/live-edit/import-kinds';
import { FigmaStep, keyOf } from '../host/figma-view';

export const connectLabel = (team: string | null) => (team ? `Connect Figma for ${team}` : 'Connect Figma');

export const connectedLabel = (connectedBy: string | null) => (connectedBy ? `Connected by ${connectedBy}` : 'Connected');

export const changing = (rows: DiffRow[]) => rows.filter((row) => row.action !== DiffAction.Skip);

export const keysOf = (rows: DiffRow[]) => changing(rows).map(keyOf);

export const applyLabel = (count: number) => (count === 1 ? 'Apply 1 token' : `Apply ${count} tokens`);

export const appliedLabel = (count: number) => (count === 1 ? 'Updated 1 token. Undo it from Changes.' : `Updated ${count} tokens. Undo them as one from Changes.`);

export const ACTION_LABEL: Record<DiffAction, string> = { [DiffAction.Add]: 'Add', [DiffAction.Update]: 'Update', [DiffAction.Skip]: 'Same' };

export const FLOW_STEPS = ['Connect', 'File link', 'Review'] as const;

const FLOW_STEP_OF: Record<FigmaStep, number> = {
  [FigmaStep.SignedOut]: 1,
  [FigmaStep.Disconnected]: 1,
  [FigmaStep.Connected]: 2,
  [FigmaStep.Diff]: 3,
  [FigmaStep.Applied]: 3
};

export const flowStepOf = (step: FigmaStep): number => FLOW_STEP_OF[step];

const GROUPS: { title: string; kinds: Kind[] }[] = [
  { title: 'Colours', kinds: [Kind.Color] },
  { title: 'Type', kinds: [Kind.Font, Kind.Size] },
  { title: 'Radius', kinds: [Kind.Radius] },
  { title: 'Spacing', kinds: [Kind.Spacing] },
  { title: 'Shadow', kinds: [Kind.Shadow] }
];

export type RowGroup = { title: string; rows: DiffRow[] };

export const groupsOf = (rows: DiffRow[]): RowGroup[] =>
  GROUPS.map(({ title, kinds }) => ({ title, rows: changing(rows).filter((row) => kinds.includes(row.kind)) })).filter((group) => group.rows.length);

export const unchangedOf = (rows: DiffRow[]) => rows.filter((row) => row.action === DiffAction.Skip);

export const unchangedLabel = (count: number) => `${count} unchanged`;
