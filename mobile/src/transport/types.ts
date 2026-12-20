export enum Route {
  Host = 'host',
  Cloud = 'cloud'
}

export enum ItemKind {
  User = 'user',
  Agent = 'agent',
  Tool = 'tool',
  Preview = 'preview',
  Proposal = 'proposal'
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
  Finished = 'finished'
}

export type ToolStep = { id: string; title: string; state: ToolState };

export type Preview = { id: string; title: string; route: string; url: string };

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
  | { kind: ItemKind.Proposal; proposal: Proposal };

export type ThreadEvent =
  | { kind: EventKind.Said; text: string }
  | { kind: EventKind.Delta; text: string }
  | { kind: EventKind.Tool; tool: ToolStep }
  | { kind: EventKind.Preview; preview: Preview }
  | { kind: EventKind.Proposal; proposal: Proposal }
  | { kind: EventKind.Finished };

export type Thread = { id: string; agent: string; title: string; last: string; updatedAt: number; running: boolean; project: string };

export type Unsubscribe = () => void;

export interface Transport {
  readonly route: Route;
  listThreads(): Promise<Thread[]>;
  history(threadId: string): Promise<Item[]>;
  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe;
  send(threadId: string, text: string): Promise<void>;
  proposals(): Promise<Proposal[]>;
  decide(proposalId: string, verdict: Verdict): Promise<void>;
}
