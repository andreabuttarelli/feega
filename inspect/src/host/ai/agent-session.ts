import type { Reviewer } from '../governance/auto-reviewer';
import type { Stance } from './permission-policy';
import type { AgentQuota } from '../usage/quota';
import type { CostReading } from '../usage/cost-ledger';
import type { TurnUsage } from '../usage/tokens';

export enum ToolStatus {
  Pending = 'pending',
  Running = 'running',
  Done = 'done',
  Failed = 'failed'
}

export enum AgentEventKind {
  Text = 'text',
  Thought = 'thought',
  Tool = 'tool',
  Plan = 'plan',
  Permission = 'permission',
  Modes = 'modes',
  Config = 'config',
  Usage = 'usage',
  Notice = 'notice',
  Task = 'task',
  Done = 'done',
  Failed = 'failed'
}

export enum TaskKind {
  Command = 'command',
  Subagent = 'subagent'
}

export enum TaskState {
  Running = 'running',
  Done = 'done',
  Failed = 'failed'
}

export type TaskView = { id: string; kind: TaskKind; title: string; status: string; command?: string; state: TaskState };

export const INTERRUPTED = 'interrupted';

export const INTERRUPTED_LINE = 'This answer was interrupted';

export const AGENT_UNREACHABLE = 'Feega could not reach the agent. Send your message again, or restart Feega if it keeps happening.';

export const AGENT_NOT_STARTED = 'The agent did not start. Check that it is installed and signed in, then send your message again.';

export type Picture = { mimeType: string; data: string };

export type ImageRef = { hash: string; mimeType: string };

export type DiffView = { path: string; before: string | null; after: string };

export type ToolView = { id: string; title: string; kind: string; status: ToolStatus; diffs: DiffView[]; command?: string; paths?: string[]; input?: Record<string, unknown>; subagent?: string; parent?: string; background?: boolean; images?: ImageRef[]; pictures?: Picture[] };

export type PlanEntryView = { content: string; status: string };

export type ModeView = { id: string; name: string; description: string; group?: string; credits?: number; zeroRetention?: true; popular?: number; fresh?: true };

export enum ConfigCategory {
  Model = 'model',
  Effort = 'thought_level'
}

export type ConfigView = { id: string; name: string; category: ConfigCategory; current: string; values: ModeView[] };

export type OptionView = { id: string; name: string; allows: boolean; always?: boolean };

export type ChatUsage = { used: number; size: number };

export type AgentEvent =
  | { kind: AgentEventKind.Text; text: string }
  | { kind: AgentEventKind.Thought; text: string }
  | { kind: AgentEventKind.Tool; tool: ToolView }
  | { kind: AgentEventKind.Plan; entries: PlanEntryView[] }
  | { kind: AgentEventKind.Permission; id: string; tool: ToolView; options: OptionView[]; reason?: string; rewrites?: string[] }
  | { kind: AgentEventKind.Modes; available: ModeView[]; current: string }
  | { kind: AgentEventKind.Config; options: ConfigView[] }
  | { kind: AgentEventKind.Usage; used: number; size: number }
  | { kind: AgentEventKind.Notice; text: string }
  | { kind: AgentEventKind.Task; task: TaskView }
  | { kind: AgentEventKind.Done; reason: string }
  | { kind: AgentEventKind.Failed; reason: string; covers?: true };

export type AgentSession = {
  id: string;
  resumed: boolean;
  images: boolean;
  directories?: boolean;
  working: boolean;
  seen: () => number;
  send: (prompt: string, images?: Picture[]) => Promise<void>;
  cancel: () => Promise<void>;
  steer?: (prompt: string, images?: Picture[]) => Promise<boolean>;
  flush?: () => void;
  answer: (id: string, optionId: string | null) => void;
  quota?: () => Promise<AgentQuota | null>;
  setMode: (id: string) => Promise<void>;
  setConfig: (id: string, value: string) => Promise<void>;
  close: () => void;
  stop: () => void;
};

export type AgentFiles = {
  read: (path: string, from?: number, count?: number) => Promise<string>;
  write: (path: string, content: string) => Promise<void>;
};

export type Launch = { command: string; args: string[]; env?: Record<string, string> };

export type McpServerSpec = { name: string; command: string; args: string[]; env: Record<string, string> } | { name: string; type: 'http' | 'sse'; url: string; headers: Record<string, string> };

export const RULES_OFF_MODES = new Set(['auto', 'bypassPermissions']);

export const ASKING_MODE = 'default';

export type AgentDeps = { chat: string; from: number; cwd: string; resume: string | null; fork?: string | null; preferred: Record<string, string>; mcp: McpServerSpec[]; directories: string[]; denied?: string[]; files: AgentFiles; policy: () => Stance; reviewer?: Reviewer; leftRulesOff?: () => void; abort?: AbortSignal; probe?: true; lost?: () => void; onQuota?: (quota: AgentQuota) => void; onCost?: (cost: CostReading) => void; onTokens?: (turn: TurnUsage) => void; emit: (event: AgentEvent, at?: number) => void };

export type OpenAgent = (launch: Launch, deps: AgentDeps) => Promise<AgentSession>;
