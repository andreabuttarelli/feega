import type { PlanProvider } from './opencode-providers';

export type { PlanProvider };

export enum PlanState {
  Out = 'out',
  Opening = 'opening',
  Waiting = 'waiting',
  Checking = 'checking',
  In = 'in',
  Failed = 'failed'
}

export enum PlanWay {
  PasteCode = 'paste-code',
  ShowCode = 'show-code',
  Key = 'key'
}

export type PlanRow = {
  agent: string;
  label: string;
  way: PlanWay;
  state: PlanState;
  url: string | null;
  code: string | null;
  problem: string | null;
  providers?: PlanProvider[];
};
