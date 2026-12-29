import type { Assignment, FeegaEvent } from '../../../../inspect/src/host/events/app-event';

export type Need = { app: string; fields: string[]; labels: string[] };

export type Settings = { muted: string[]; runsPerDay: number };

export type Limits = { since: number; projectRuns: number; teamRuns: number; projectMinutes: number; teamMinutes: number; runMinutes: number; projectTokens: number; teamTokens: number; runTokens: number; month: number; projectCredits: number; teamCredits: number; runCredits: number; lookCredits: number };

export type LookLimits = { since: number; project: number; team: number; month: number; projectCredits: number; teamCredits: number; runCredits: number; lookCredits: number };

export type Spent = { project: number; team: number };

export type Scheduled = { id: string; name: string; agent: string; schedule: string; runsPerDay: number; nextAt: number | null };

export type Agent = { id: string; role: string };

export type Watch = { toolkit: string; slug: string; config: Record<string, unknown> };

export type Project = {
  projectId: string;
  orgId: string;
  userId: string;
  name: string;
  repo: string | null;
  timezone: string;
  settings: Settings;
  routines: Scheduled[];
  assignments: Assignment[];
  followed: string[];
  told: string[];
  agents: Agent[];
  watches: Watch[];
  choices?: Record<string, Record<string, string>>;
  needs?: Need[];
  silent?: string[];
  lookedAt: number;
  startedAt: number;
  head: string | null;
};

export type HeldEvent = FeegaEvent & { key: string };

export enum ReadOutcome {
  Answered = 'answered',
  Refused = 'refused',
  TooLarge = 'too_large'
}

export type AppRead = { runId: string; orgId: string; tool: string; outcome: ReadOutcome; chars: number; at: number };

export enum RunKind {
  Work = 'work',
  Tell = 'tell'
}

export enum RunState {
  Waiting = 'waiting',
  Starting = 'starting',
  Running = 'running',
  Done = 'done',
  Failed = 'failed',
  Expired = 'expired'
}

export enum Result {
  Proposed = 'proposed',
  Nothing = 'nothing',
  Failed = 'failed'
}

export type Run = {
  id: string;
  projectId: string;
  orgId: string;
  key: string;
  kind: RunKind;
  state: RunState;
  agent: string;
  wokeBy: string;
  routineId: string | null;
  content: string;
  line: string;
  result: Result | null;
  attempts: number;
  createdAt: number;
  movedAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  tokens: number | null;
  inChat: boolean;
  aiSpent: number;
  charged: number | null;
  machineId: string | null;
  machineFrom: number;
  settled: boolean;
};

export type NewRun = Pick<Run, 'projectId' | 'orgId' | 'key' | 'kind' | 'state' | 'agent' | 'wokeBy' | 'routineId' | 'content' | 'line' | 'createdAt'>;

export type ProactiveStore = {
  projects: () => Promise<Project[]>;
  project: (projectId: string) => Promise<Project | null>;
  save: (project: Project) => Promise<void>;
  addEvent: (orgId: string, event: HeldEvent) => Promise<void>;
  events: (projectId: string) => Promise<HeldEvent[]>;
  dropEvents: (projectId: string, keys: string[]) => Promise<void>;
  addRun: (run: NewRun) => Promise<Run | null>;
  run: (id: string) => Promise<Run | null>;
  runsSince: (orgId: string, since: number) => Promise<Run[]>;
  open: (projectId: string) => Promise<Run[]>;
  move: (id: string, from: RunState, patch: Partial<Run>) => Promise<boolean>;
  claimRun: (run: Run, now: number, limits: Limits) => Promise<boolean>;
  claimLook: (orgId: string, projectId: string, at: number, slot: string, limits: LookLimits) => Promise<boolean>;
  lease: (projectId: string, now: number, until: number) => Promise<boolean>;
  release: (projectId: string) => Promise<void>;
  logRead: (read: AppRead) => Promise<void>;
  reads: (runId: string) => Promise<AppRead[]>;
  claimEvent: (orgId: string, key: string, projectId: string) => Promise<boolean>;
  spent: (orgId: string, projectId: string, month: number, runCredits: number, lookCredits: number) => Promise<Spent>;
  unsettled: (projectId: string) => Promise<Run[]>;
  holdAi: (runId: string, requestId: string, millicredits: number, cap: number) => Promise<boolean>;
  settleAi: (requestId: string, millicredits: number) => Promise<void>;
};
