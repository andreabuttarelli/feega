import type { FeegoLook } from '../../../packages/faces/src';
import type { Run } from '../state/runs';
import type { Usage } from '../state/usage';

export enum Route {
  Host = 'host',
  Cloud = 'cloud'
}

export enum ItemKind {
  User = 'user',
  Agent = 'agent',
  Tool = 'tool',
  Preview = 'preview',
  Permission = 'permission',
  Error = 'error',
  Note = 'note',
  Thought = 'thought',
  Plan = 'plan',
  Peer = 'peer',
  Imported = 'imported',
  Moved = 'moved'
}

export enum ToolState {
  Running = 'running',
  Done = 'done',
  Failed = 'failed'
}

export class Unreachable extends Error {}

export enum InboxMark {
  Seen = 'seen',
  Later = 'later',
  Now = 'now'
}

export enum Verdict {
  Reply = 'reply',
  Accept = 'accept',
  Discard = 'discard',
  Never = 'never',
  Tweak = 'tweak',
  Another = 'another'
}

export enum CardKind {
  Proposal = 'proposal',
  Run = 'run',
  Note = 'note'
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
  Permission = 'permission',
  Thinking = 'thinking',
  Retried = 'retried',
  Planned = 'planned',
  Answered = 'answered',
  Failed = 'failed',
  Notice = 'notice',
  Working = 'working',
  Queue = 'queue',
  Finished = 'finished',
  Refused = 'refused',
  Unsent = 'unsent',
  Held = 'held',
  TakenBack = 'taken-back',
  Mirrored = 'mirrored'
}

export type PlanEntry = { content: string; status: string };

export enum PeerKind {
  Message = 'message',
  Reply = 'reply'
}

export type PeerFrom = { slug: string; name: string; provider: string; chat: string | null; launched?: string; face?: FeegoLook; address?: string };

export type TaskCard = { title: string; rows: { title: string; detail?: string }[]; queued: number };

export type ConnectAction = { label: string; toolkit: string };

export type Preview = { id: string; title: string; route: string; url: string };

export type PermissionOption = { id: string; name: string; allows: boolean };

export type Diff = { path: string; before: string | null; after: string };

export type ToolStep = { id: string; title: string; state: ToolState; kind: string; diffs: Diff[]; command: string | null; parent: string | null };

export type Queued = { id: string; text: string; atNextStep: boolean };

export type Brief = { asks: string; onYes: string; consequences: string; details: string };

export type Proposal = {
  id: string;
  kind: CardKind;
  chat: string | null;
  files: number;
  added: number | null;
  removed: number | null;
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
  at?: number;
  away?: string;
  brief?: Brief;
  answers?: string[];
  later?: boolean;
};

export type Direction = Proposal & { name: string };

export type DirectionSet = { id: string; chat: string | null; title: string; directions: Direction[] };

export type Version = { ref: string; title: string; line: string; at: number };

export type Versions = { possible: boolean; say: string | null; versions: Version[] };

export type Restored = { text: string; undo: string | null };

export type Comment = { id: string; author: string; body: string; selector: string; file: string; line: number; column: number; parent: string | null; at: number; resolved: boolean };

export type Comments = { enabled: boolean; comments: Comment[] };

export type Picture = { uri: string } | { reason: string };

export type Pictures = { before: Picture; after: Picture };

export enum FileShape {
  Picture = 'picture',
  Svg = 'svg',
  Note = 'note',
  Page = 'page',
  Text = 'text'
}

export type FileView = { ok: true; path: string; shape: FileShape; mime: string; data: string; line: number } | { ok: false; path: string; reason: string; private?: true };

export type ImageRef = { hash: string; mimeType: string };

export type CloudImage = { cloudId: string; mimeType: string; uri?: string };

export type SentImage = ImageRef | { uri: string } | CloudImage;

export type SendPicture = { mimeType: string; data: string };

export type Item =
  | { kind: ItemKind.User; text: string; context?: string | null; images?: SentImage[]; imported?: true; origin?: string; task?: TaskCard; connect?: ConnectAction[]; setup?: true; mids?: string[]; local?: true }
  | { kind: ItemKind.Agent; text: string; imported?: true }
  | { kind: ItemKind.Tool; tool: ToolStep; imported?: true }
  | { kind: ItemKind.Preview; preview: Preview }
  | { kind: ItemKind.Permission; id: string; title: string; options: PermissionOption[]; diffs: Diff[]; reason?: string }
  | { kind: ItemKind.Error; text: string; unsent?: true; local?: true }
  | { kind: ItemKind.Note; text: string }
  | { kind: ItemKind.Thought; text: string }
  | { kind: ItemKind.Plan; entries: PlanEntry[] }
  | { kind: ItemKind.Peer; from: PeerFrom; peer: PeerKind; text: string }
  | { kind: ItemKind.Imported; items: Item[] }
  | { kind: ItemKind.Moved; project: string };

export type ThreadEvent =
  | { kind: EventKind.Mirrored; items: Item[] }
  | { kind: EventKind.Said; text: string; context?: string | null; images?: SentImage[]; mid?: string }
  | { kind: EventKind.Delta; text: string }
  | { kind: EventKind.Tool; tool: ToolStep }
  | { kind: EventKind.Preview; preview: Preview }
  | { kind: EventKind.Permission; id: string; title: string; options: PermissionOption[]; diffs: Diff[]; reason?: string }
  | { kind: EventKind.Thinking; text: string }
  | { kind: EventKind.Retried }
  | { kind: EventKind.Planned; entries: PlanEntry[] }
  | { kind: EventKind.Answered; id: string }
  | { kind: EventKind.Failed; text: string; local?: true }
  | { kind: EventKind.Notice; text: string }
  | { kind: EventKind.Working; working: boolean; opening?: boolean }
  | { kind: EventKind.Queue; queue: Queued[] }
  | { kind: EventKind.Finished }
  | { kind: EventKind.Refused; of: string; text: string }
  | { kind: EventKind.Unsent; text: string }
  | { kind: EventKind.Held; held: boolean }
  | { kind: EventKind.TakenBack; text: string };

export type Thread = { id: string; agent: string; title: string; last: string; updatedAt: number; running: boolean; project: string; place?: string; offline?: boolean; slug?: string | null; parent?: string | null; waiting?: boolean; queued?: number; cwd?: string; reachable?: boolean; createdAt?: number; persona?: string; face?: FeegoLook; name?: string; named?: boolean; free?: true };

export type RailGroup = { id: string; name: string | null; chats: string[] };

export type Rail = { groups: RailGroup[]; pins: string[] };

export enum ConfigCategory {
  Model = 'model',
  Effort = 'thought_level'
}

export type Option = { id: string; name: string; description: string; group?: string; credits?: number; zeroRetention?: true; popular?: number; fresh?: true };

export type Config = { id: string; name: string; category: ConfigCategory; current: string; values: Option[] };

export enum UpgradePhase {
  None = 'none',
  Offered = 'offered',
  Waiting = 'waiting',
  Switching = 'switching',
  Done = 'done',
  Failed = 'failed'
}

export type Upgrade = { phase: UpgradePhase; to?: { id: string; name: string }; reason?: string };

export type ChatSetup = { images?: boolean; provider: string; configs: Config[]; modes: Option[]; mode: string | null; upgrade: Upgrade; usage: Usage | null };

export enum AgentState {
  Active = 'active',
  Hidden = 'hidden',
  Off = 'off'
}

export type TeamAgent = { slug: string; name: string; role: string; provider: string; face?: string; color?: string; state?: AgentState };

export type Provider = { id: string; label: string; installed: boolean; install: string; model?: string };

export type Roster = { team: TeamAgent[]; providers: Provider[] };

export const NO_PROJECT = '~none';

export type StartTarget = { provider: string; slug?: string; project?: string; computer?: string };

export type AdoptItem = { role: 'user'; text: string; mid: string; images?: SendPicture[] } | { role: 'agent'; text: string };

export type Subagent = { id: string; chat: string; name: string; startedAt: number; status: string };

export type Attach = { mid?: string; context: string | null; files: { name: string; path: string }[]; pictures?: SendPicture[] };

export type BoardItemRef = { id: string; kind: string; name?: string; content: string; x: number; y: number; w: number; h: number };

export type BoardRef = { id: string; title: string; items: BoardItemRef[] };

export enum SessionSource {
  ClaudeCode = 'claude-code',
  Codex = 'codex'
}

export type Imported = { chat: string } | { error: string };

export type Session = { source: SessionSource; id: string; title: string; at: number; count: number; agent: string };

export type Unsubscribe = () => void;

export type { Run } from '../state/runs';

export type RoutineRun = { at: string; outcome: string; note?: string };

export type Routine = { id: string; name: string; enabled: boolean; trigger: string; agent: string; prompt: string; model: string; next: number | null; runsToday: number; runsPerDay: number; needsHost: boolean; history: RoutineRun[]; running: boolean };

export interface Transport {
  setFace(threadId: string, look: FeegoLook): Promise<void>;
  routines(threadId: string, project?: string): Promise<Routine[]>;
  setRoutine(threadId: string, routineId: string, enabled: boolean, project?: string): Promise<Routine[]>;
  readonly route: Route;
  listThreads(): Promise<Thread[]>;
  watchThreads?(listener: (list: { threads: Thread[]; rail: Rail | null }) => void): () => void;
  keptRail?(): Rail | null;
  history(threadId: string): Promise<Item[]>;
  watch(threadId: string, onEvent: (event: ThreadEvent) => void): Unsubscribe;
  send(threadId: string, text: string, attach?: Attach): Promise<void>;
  start(text: string, target?: StartTarget, attach?: Attach): Promise<string>;
  adopt?(agent: string, items: AdoptItem[], chat?: string): Promise<string>;
  proposals(): Promise<Proposal[]>;
  watchProposals?(moved: () => void): Unsubscribe;
  mark?(ids: string[], mark: InboxMark): Promise<void>;
  reviews(threadId: string, onChange: (sets: DirectionSet[]) => void): Unsubscribe;
  decide(proposalId: string, verdict: Verdict, say?: string): Promise<void>;
  undo(proposalId: string): Promise<void>;
  pictures(proposalId: string): Promise<Pictures>;
  versions(threadId: string): Promise<Versions>;
  restore(threadId: string, ref: string): Promise<Restored>;
  comments(threadId: string): Promise<Comments>;
  answerComment(threadId: string, comment: Comment, text: string): Promise<Comments>;
  file(threadId: string, path: string, line?: number): Promise<FileView>;
  image(threadId: string, ref: ImageRef): Promise<{ uri: string }>;
  kept?(threadId: string): Promise<Item[]>;
  showOnComputer(threadId: string, path: string, line?: number): Promise<void>;
  answer(threadId: string, permissionId: string, optionId: string | null): Promise<void>;
  stop(threadId: string): Promise<void>;
  unqueue(threadId: string, queuedId: string): Promise<void>;
  takeBack?(threadId: string): void;
  editQueued(threadId: string, queuedId: string, text: string): Promise<void>;
  subagents(onChange: (rows: Subagent[]) => void): Unsubscribe;
  runs(onChange: (rows: Run[]) => void): Unsubscribe;
  applyRun(runId: string): Promise<void>;
  discardRun(runId: string): Promise<void>;
  files(query: string): Promise<string[]>;
  boards(): Promise<BoardRef[]>;
  sessions(): Promise<Session[]>;
  importSession(session: Session, picked?: string | null): Promise<Imported>;
  retry(threadId: string): Promise<void>;
  older?(threadId: string): void;
  rename(threadId: string, title: string): Promise<void>;
  remove(threadId: string): Promise<void>;
  detail(onChange: (level: string) => void): Unsubscribe;
  setDetail(level: string): Promise<void>;
  roster(): Promise<Roster>;
  setAgentState(slug: string, state: AgentState): Promise<void>;
  policy(onChange: (policy: string) => void): Unsubscribe;
  setPolicy(policy: string): Promise<void>;
  setup(threadId: string, onChange: (setup: Partial<ChatSetup>) => void): Unsubscribe;
  setConfig(threadId: string, config: string, value: string): Promise<void>;
  setMode(threadId: string, mode: string): Promise<void>;
  upgrade(threadId: string): Promise<void>;
  switchAgent(threadId: string, target: StartTarget): Promise<void>;
}
