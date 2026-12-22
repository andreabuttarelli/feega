export enum Route {
  Host = 'host',
  Cloud = 'cloud'
}

export enum ItemKind {
  User = 'user',
  Agent = 'agent',
  Tool = 'tool',
  Preview = 'preview',
  Proposal = 'proposal',
  Permission = 'permission',
  Error = 'error',
  Note = 'note'
}

export enum ToolState {
  Running = 'running',
  Done = 'done',
  Failed = 'failed'
}

export enum Verdict {
  Accept = 'accept',
  Discard = 'discard',
  Redo = 'redo'
}

export enum ProposalState {
  Ready = 'ready',
  Accepted = 'accepted',
  Discarded = 'discarded',
  Redoing = 'redoing'
}

export enum EventKind {
  Said = 'said',
  Delta = 'delta',
  Tool = 'tool',
  Preview = 'preview',
  Proposal = 'proposal',
  Permission = 'permission',
  Answered = 'answered',
  Failed = 'failed',
  Notice = 'notice',
  Working = 'working',
  Queue = 'queue',
  Finished = 'finished'
}

export type ToolStep = { id: string; title: string; state: ToolState };

export type Preview = { id: string; title: string; route: string; url: string };

export type PermissionOption = { id: string; name: string; allows: boolean };

export type Diff = { path: string; before: string | null; after: string };

export type Queued = { id: string; text: string; atNextStep: boolean };

export type Proposal = {
  id: string;
  agent: string;
  title: string;
  route: string;
  summary: string;
  paths: string[];
  pr: number | null;
  note: string | null;
  state: ProposalState;
  beforeUrl: string;
  afterUrl: string;
  project: string;
};

export type Item =
  | { kind: ItemKind.User; text: string }
  | { kind: ItemKind.Agent; text: string }
  | { kind: ItemKind.Tool; tool: ToolStep }
  | { kind: ItemKind.Preview; preview: Preview }
  | { kind: ItemKind.Proposal; proposal: Proposal }
  | { kind: ItemKind.Permission; id: string; title: string; options: PermissionOption[]; diffs: Diff[] }
  | { kind: ItemKind.Error; text: string }
  | { kind: ItemKind.Note; text: string };

export type ThreadEvent =
  | { kind: EventKind.Said; text: string }
  | { kind: EventKind.Delta; text: string }
  | { kind: EventKind.Tool; tool: ToolStep }
  | { kind: EventKind.Preview; preview: Preview }
  | { kind: EventKind.Proposal; proposal: Proposal }
  | { kind: EventKind.Permission; id: string; title: string; options: PermissionOption[]; diffs: Diff[] }
  | { kind: EventKind.Answered; id: string }
  | { kind: EventKind.Failed; text: string }
  | { kind: EventKind.Notice; text: string }
  | { kind: EventKind.Working; working: boolean }
  | { kind: EventKind.Queue; queue: Queued[] }
  | { kind: EventKind.Finished };

export type Thread = { id: string; agent: string; title: string; last: string; updatedAt: number; running: boolean; project: string; offline?: boolean };

export type Unsubscribe = () => void;

export interface Transport {
  readonly route: Route;
  listThreads(): Promise<Thread[]>;
  history(threadId: string): Promise<Item[]>;
  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe;
  send(threadId: string, text: string): Promise<void>;
  start(text: string): Promise<string>;
  proposals(): Promise<Proposal[]>;
  decide(proposalId: string, verdict: Verdict): Promise<void>;
  answer(threadId: string, permissionId: string, optionId: string | null): Promise<void>;
  stop(threadId: string): Promise<void>;
  unqueue(threadId: string, queuedId: string): Promise<void>;
}
