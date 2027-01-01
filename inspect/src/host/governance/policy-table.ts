import { ActionClass } from './action-class';
import type { BlockList } from './hard-blocks';

export enum Mode {
  Allow = 'allow',
  Ask = 'ask',
  Block = 'block'
}

export type PolicyTable = Record<ActionClass, Mode>;

export type Overrides = Partial<PolicyTable>;

export type Caution = { taintAsks: ActionClass[]; policyFileAsks: boolean };

export const CAUTIOUS: Caution = { taintAsks: [ActionClass.Send, ActionClass.Memory], policyFileAsks: true };

export type Rules = { table: PolicyTable; blocks?: BlockList; review?: boolean; caution?: Caution; confined?: boolean };

const NEVER_ALLOWED: Overrides = { [ActionClass.Approve]: Mode.Block };

export const allMode = (mode: Mode): PolicyTable => Object.fromEntries(Object.values(ActionClass).map((each) => [each, mode])) as PolicyTable;

const TIGHTNESS: Record<Mode, number> = { [Mode.Allow]: 0, [Mode.Ask]: 1, [Mode.Block]: 2 };

export const tighter = (a: Mode, b: Mode): Mode => (TIGHTNESS[a] >= TIGHTNESS[b] ? a : b);

const tightened = (base: PolicyTable, wanted: Overrides): PolicyTable =>
  Object.fromEntries((Object.keys(base) as ActionClass[]).map((each) => [each, tighter(base[each], wanted[each] ?? Mode.Allow)])) as PolicyTable;

export const tableOf = (base: PolicyTable, project: Overrides, agent: Overrides | undefined): PolicyTable => ({ ...tightened(base, { ...project, ...agent }), ...NEVER_ALLOWED });

export const isMode = (value: unknown): value is Mode => Object.values(Mode).includes(value as Mode);

export const isActionClass = (value: unknown): value is ActionClass => Object.values(ActionClass).includes(value as ActionClass);
