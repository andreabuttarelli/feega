import { Mode, type Caution, type PolicyTable, type Rules } from './policy-table';
import type { BlockList } from './hard-blocks';
import type { ActionClass } from './action-class';

const TIGHTNESS: Record<Mode, number> = { [Mode.Allow]: 0, [Mode.Ask]: 1, [Mode.Block]: 2 };

const tighter = (a: Mode, b: Mode): Mode => (TIGHTNESS[a] >= TIGHTNESS[b] ? a : b);

const tableOf = (a: PolicyTable, b: PolicyTable): PolicyTable => Object.fromEntries((Object.keys(a) as ActionClass[]).map((each) => [each, tighter(a[each], b[each])])) as PolicyTable;

const union = <T>(a: T[], b: T[]): T[] => [...new Set([...a, ...b])];

const cautionOf = (a?: Caution, b?: Caution): Caution | undefined => (a && b ? { taintAsks: union(a.taintAsks, b.taintAsks), policyFileAsks: a.policyFileAsks || b.policyFileAsks } : (a ?? b));

const blocksOf = (a?: BlockList, b?: BlockList): BlockList | undefined => (a && b ? { commands: union(a.commands, b.commands), paths: union(a.paths, b.paths) } : (a ?? b));

export const stricter = (a: Rules, b: Rules): Rules => ({
  table: tableOf(a.table, b.table),
  caution: cautionOf(a.caution, b.caution),
  blocks: blocksOf(a.blocks, b.blocks),
  review: Boolean(a.review || b.review),
  confined: Boolean(a.confined || b.confined)
});
