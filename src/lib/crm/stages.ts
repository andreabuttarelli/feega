export enum Stage {
  Lead = 'lead',
  Contacted = 'contacted',
  Replied = 'replied',
  CallBooked = 'call_booked',
  CallDone = 'call_done',
  Trial = 'trial',
  Paying = 'paying',
  Lost = 'lost'
}

type StageEntry = { id: Stage; label: string; inFunnel: boolean; settled: boolean };

export const STAGES: readonly StageEntry[] = [
  { id: Stage.Lead, label: 'Lead', inFunnel: true, settled: false },
  { id: Stage.Contacted, label: 'Contacted', inFunnel: true, settled: false },
  { id: Stage.Replied, label: 'Replied', inFunnel: true, settled: false },
  { id: Stage.CallBooked, label: 'Call booked', inFunnel: true, settled: false },
  { id: Stage.CallDone, label: 'Call done', inFunnel: true, settled: false },
  { id: Stage.Trial, label: 'Trial', inFunnel: true, settled: false },
  { id: Stage.Paying, label: 'Paying', inFunnel: true, settled: true },
  { id: Stage.Lost, label: 'Lost', inFunnel: false, settled: true }
];

const entryOf = (stage: Stage) => STAGES.find((entry) => entry.id === stage) as StageEntry;

export const stageLabel = (stage: Stage) => entryOf(stage).label;

export const isSettled = (stage: Stage) => entryOf(stage).settled;

export const isStage = (value: string): value is Stage => STAGES.some((entry) => entry.id === value);
