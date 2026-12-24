import type { FlowMark } from './flow-status';

export type FlowListRow = { slug: string; name: string; mark: FlowMark; urls: string[] };

const nothing = () => undefined;

export const flowList = $state<{ rows: FlowListRow[]; missing: number; record: () => void; find: () => void; agents: () => void; fill: () => void }>({ rows: [], missing: 0, record: nothing, find: nothing, agents: nothing, fill: nothing });
