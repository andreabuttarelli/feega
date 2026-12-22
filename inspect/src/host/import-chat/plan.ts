import type { AcpId } from '../ai/acp-agents';

export enum Origin {
  Local = 'local',
  Pasted = 'pasted',
  File = 'file'
}

export enum Plan {
  Resume = 'resume',
  Summary = 'summary'
}

export enum Why {
  NoSession = 'no-session',
  OtherAgent = 'other-agent',
  NotInstalled = 'not-installed',
  CannotLoad = 'cannot-load'
}

export type PlanInput = { origin: Origin; resumable: boolean; agent: AcpId | null; picked: AcpId | null; installed: AcpId[] };

export type Planned = { plan: Plan.Resume; agent: AcpId } | { plan: Plan.Summary; agent: AcpId; why: Why };

const SUMMARY_RULES: { why: Why; applies: (input: PlanInput) => boolean }[] = [
  { why: Why.NoSession, applies: ({ origin, agent }) => origin !== Origin.Local || agent === null },
  { why: Why.OtherAgent, applies: ({ picked, agent }) => picked !== null && picked !== agent },
  { why: Why.NotInstalled, applies: ({ agent, installed }) => agent !== null && !installed.includes(agent) },
  { why: Why.CannotLoad, applies: ({ resumable }) => !resumable }
];

export function planOf(input: PlanInput): Planned | null {
  const { agent, picked, installed } = input;
  const rule = SUMMARY_RULES.find((each) => each.applies(input));
  if (!rule && agent !== null) {
    return { plan: Plan.Resume, agent };
  }

  const into = picked ?? (agent !== null && installed.includes(agent) ? agent : installed[0]);

  return into === undefined ? null : { plan: Plan.Summary, agent: into, why: rule?.why ?? Why.NoSession };
}
