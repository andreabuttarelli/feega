import { awaitsAnswer, lastAgentText } from '../ask-first/waiting';
import { tally } from '../usage/cost-ledger';
import { CHANGES_KEPT, changeBetween, changesSince, PHONE_REQUEST_PREFIX, RESYNC_REQUEST_PREFIX, type Change, type Have } from '../../../../packages/chat-mirror/src';
import { lookForChat, nameOf as shownName, type FeegoLook } from '../../../../packages/faces/src';
import { WriteRoute } from '../proposals/chat-route';
import type { Proposed } from '../proposals/chat-route';
import { artifactNote, ArtifactPlace } from './artifact-note';
import { artifactsDir, chatAttachmentsDir, ensureLocalArtifacts } from '../chat-folder';
import { placed, slice } from './placed-files';
import type { DetachedRuns } from '../agent-runs/detached/client';
import { statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { quotaBook, type QuotaReading } from '../usage/quota-book';
import type { CostStore } from '../usage/cost-ledger';
import { AdapterState, AiListReason, AiState, MessageOrigin, ToView, type AdoptItem, type Sender, type AdapterRow, type AiCredits, type ChatRow, type TaskCard, type ViewMessage } from '../../messages';
import type { AgentEnv } from '../agents';
import { isPersonArchived, rememberAuthors, type ArchiveReason } from '../chats/chat-files';
import { identifyRows, storedIdentities } from '../chats/row-identity';
import { ownsChat } from '../share/chat-ledger';
import { AcpId, adapterOf, acpAgents, Billing, billingOf, launchOf, offered, opensPageOnStart, runnable, usesGateway, type AcpAgent } from './acp-agents';
import { creditsRelay, type GatewayAccess } from './credits-relay';
import { openCodeEnv, openCodeModelOf } from './opencode-config';
import { MODEL_CONFIG, NO_MARKS, claudeEdits, labelOfValue, makerOfValue, otherMakerOf, soldConfigs, withoutModel } from './sold-models';
import { startingModelOf, type FeegaModel } from '../../../../src/lib/ai-models';

export type { GatewayAccess };
import type { Adapters } from './adapters';
import { rolePrompt, type AgentDef } from '../../agents/agent-def';
import { refusalText, vet, type Run, type Turn } from '../../agents/team';
import { groupRoster, groupUpdate } from '../../agents/group-roster';
import { readAddress } from '../../../../packages/chat-address/src';
import { groupMessages, type GroupCard, type GroupLink, type GroupNote, type GroupReply } from './group-messages';
import { chatsProject, dirKey } from '../chats/all-chats';
import { Reach, allows, refusalOf } from '../../agents/agent-state';
import { PeerPrefix, peerPrompt, teamRoster, teamUpdate, type Teammate } from '../../agents/team-roster';
import { AlertKind, alertOf, type Alert, type AlertSink } from './agent-alert';
import { PushKind, type PushEvent } from '../../../../packages/share-protocol/src/push';
import { AgentErrorClass, agentErrorClass, agentErrorText } from './agent-error';
import { DEFAULT_EXPIRY_MS, approvalKey, approvalRow, waitText, type ApprovalRow } from '../governance/approvals';
import { ROUTINE_CHAT, type SpendGuard } from '../governance/spend';
import { isPolicy, rulesOf, type Policy, type Stance } from './permission-policy';
import { DENIED_TOOLS } from '../governance/confined';
import { setupRefusal } from '../../welcome/setup-guard';
import { AgentEventKind, ConfigCategory, INTERRUPTED, INTERRUPTED_LINE, ToolStatus, type AgentEvent, type AgentFiles, type AgentSession, type ChatUsage, type ConfigView, type Launch, type McpServerSpec, type ModeView, type OpenAgent, type ImageRef, type Picture, type OptionView } from './agent-session';
import type { Attached } from '../../attachments';
import { plainOf } from '../../pasted-text';
import { createHash, randomUUID } from 'node:crypto';
import { Delivery, deliveryOf, reachesAtNextStep } from './delivery';
import { LIMIT_NOTE, pauseAfter, pauseOf, resetOf, withPause } from './limit-pause';
import { putBackEdits, writesIn } from './shared-folder';
import { isStep, NOT_WRITING, writing, type Writing } from './step';
import { edited, enqueue, merged, removed, viewOf, type Queued } from './message-queue';
import { handoffPrompt } from './handoff';
import { toolPoint } from './tool-point';
import { activityOf } from '../parallel/activity';
import { hasCompaction, NO_COMPACT, effectiveSetting, resolveCompaction, withCompaction, type CompactSetting, type CompactSettings, type CompactTarget } from './auto-compact';
import { stricter } from '../governance/stricter';
import { HelperVerb, NOT_YOURS, descendantsOf, mentionHint, mentionOf, pageOf, type HelperAction, type HelperDone } from './helper-control';
import { helperAllowed, isOffer, pickHelper, unmet, type HelperAsk, type Offer } from './helper-choice';
import { loginByUse, type RunStatus } from './login-billing';
import { ProbeState, ProbeWhy, providerProbes, type ProbeEntry, type ProbeOutcome, type SavedProbes } from './provider-probes';
import { childEnvOf } from '../child-env';
import { DELEGATE_BRIEF, Isolation, resultText } from './delegate-text';
import { subagentTracker } from './subagents';
import { turnWatch, type TurnWatch } from './turn-changes';
import { checkAsk, type CheckAsk } from './design-check-ask';
import type { ChangedFile, Finding } from '@feega/live-edit/turn-findings';
import { TurnEnd, TurnVerdict, turnHistory, turnLog, type TurnEntry, type TurnStore } from './turn-log';
import { dropUndo, keepTurnUndo, readUndo, TURN_ID, type UndoFile } from '../proposals/undo-store';
import { modelFallback } from './model-fallback';
import { listedSwitch, onlyListed } from './listed-models';
import { modelSwitch } from './model-switch';
import { DEFAULT_LIMITS, stallGuard, type StallLimits } from './stall-guard';
import { answered, CANCELLED, cutOffAsk, heard as transcribed, isWritten, peerSaid, reopened, said, ItemKind, PeerKind, type ConnectAction, type Item, type Pause, type PeerFrom } from './transcript';
import { RECHECK_MS } from './sdk-update';
import { versionFrom, versionLine } from '../../agent-version';

const NOT_STARTED = 'start an agent first';
const DELETE_ACTION = 'Delete';
const FEEGA_CUT_OFF = 'This answer was interrupted: Feega closed, and its relay on this computer closed with it. Your message was not sent again.';
const SWITCHED = (label: string): string => `Switched to ${label}`;

const CLAUDE_ONLY = 'This chat runs on Claude for now.';
const SWITCH_WHEN_DONE = 'Wait for the answer to finish, then switch the model.';

const EDITS_FRESH_MS = 60_000;
const HOST_RESTARTED_NOTE = 'This answer was interrupted: Feega restarted. Your message was not sent again.';
const TITLE_MAX = 40;
const LAST_LINE_MAX = 120;
const NOT_IN_CHAT = 'This tool works only inside a Feega agent chat.';
const NO_GROUPS = 'Chats have no groups here.';
const STOPPED_TEXT = 'The user stopped this conversation.';
const NO_REPLY_TEXT = '(the agent finished without a text reply)';
const NO_SUCH_MESSAGE = 'No message with that handle. It may already have been answered.';
const COMPACT_KIND = 'compact';
const COMPACT_TITLE = 'Compacting conversation';
const QUEUED_REPLY = '(queued for the next turn)';
const BILLING_TTL_MS = 30000;
const PROBES_AT_ONCE = 2;
const START_MS = 60_000;
const ONE_MS = 25000;
const ABANDON_MS = 40000;
const GIVE_UP_EARLY_MS = 2000;
const PROBE_FRESH_MS = 10 * 60 * 1000;
const WARM_DELAY_MS = 4000;
const LIST_WHY: Record<AiListReason, ProbeWhy> = {
  [AiListReason.Background]: ProbeWhy.Background,
  [AiListReason.Focus]: ProbeWhy.Focus,
  [AiListReason.Again]: ProbeWhy.Again
};
const NOT_USED_YET = 'open a chat with it once';
const NO_BROWSER_ENV = { BROWSER: 'true', NO_BROWSER: 'true' };
const NOT_SIGNED_IN = 'it did not start. Check that it is installed and signed in.';
const NO_NESTING = 'A delegated run cannot delegate again. Do the work yourself.';
const INTERRUPT_NOTE = 'You were interrupted so the messages below could reach you. Continue your previous task, taking them into account.';
const RESUME_TEXT = 'Continue.';
const LIMIT_TICK_MS = 15_000;
const STOP_GRACE_MS = 3000;
const SHARED_FOLDER_TAKEN = 'Another agent is changing files in this folder. Nothing was written.';
const SHARED_COPY_NOTE = 'Another agent is changing files here, so this one works in its own copy.';
const PERMIT_PREFIX = 'permit-';
const PERMIT_YES = 'yes';
const PERMIT_NO = 'no';
const PERMIT_CANCELLED = 'Cancelled';
const PERMIT_OPTIONS: OptionView[] = [
  { id: PERMIT_YES, name: 'Allow', allows: true },
  { id: PERMIT_NO, name: 'Not now', allows: false }
];

export const MAX_LIVE = 4;

export const LIVE_CHATS = 50;

const MAX_DELEGATED = MAX_LIVE - 1;

export type ChatRuns = {
  begin: (agent: string, prompt: string) => Promise<{ id: string; dir: string } | null>;
  attach: (run: string, chat: string) => void;
  dirOf: (chat: string) => string | null;
  dirsOf?: (chat: string) => string[];
  began: (chat: string) => void;
  ended: (chat: string, ending: { summary: string; plan: string[] }) => Promise<void>;
  reject: (run: string) => Promise<void>;
  stopped?: (chat: string) => Promise<void>;
  restored?: () => Promise<void>;
  working?: (chat: string) => boolean;
  missing?: (dir: string) => Promise<string | null>;
};

export type RoleStart = { slug: string; name?: string; prompt: string; team: string };

export enum ReplyTo {
  Poll = 'poll',
  Thread = 'thread'
}

export type Sent = { ok: true; handle: string; later?: true } | { ok: false; error: string };

export type Started = { ok: true } | { ok: false; error: string };

export type Delegation = HelperAsk & { from: string; task: string; title?: string; isolation: Isolation };

export type Delegated = { ok: true; chat: string } | { ok: false; error: string };

export type Choices = { ok: true; providers: Offer[] } | { ok: false; error: string };

export type Answer = { pending: true } | { reply: string } | { error: string };

type Outcome = { reply: string } | { error: string };

type Peer = { from: PeerFrom; kind: PeerKind; turn: Turn };

type Input = { text: string; context: string | null; images: Picture[]; files?: Attached[]; peer?: Peer; by?: Sender; brief?: string; heard?: () => void; fromQueue?: true; check?: CheckAsk };

const PEER_PREFIX: Record<PeerKind, PeerPrefix> = { [PeerKind.Message]: PeerPrefix.Message, [PeerKind.Reply]: PeerPrefix.Reply };

const SILENCED: AlertKind[] = [AlertKind.Finished];

function refusalFor(agent: AcpAgent, env: AgentEnv): string {
  if (usesGateway(agent.id)) {
    return SIGN_IN_FOR_FEEGA;
  }

  return !offered(env, agent.id) ? ONLY_FEEGA : `${agent.label} is not installed. Install it with: ${agent.install}`;
}

const metaOf = (record: ChatRecord): ChatMeta => ({ id: record.id, agent: record.agent, slug: record.slug ?? null, title: record.title, createdAt: record.createdAt, updatedAt: record.updatedAt, ...(record.author && { author: record.author }), ...(record.face && { face: record.face }), ...(record.name && { name: record.name }), ...(record.named && { named: true }), ...(record.role && { role: record.role }), ...(record.team && { team: record.team }), ...launchedOf(record) });

const signatureOf = (record: ChatRecord): string => `${record.updatedAt}:${record.items.length}:${record.title}:${record.name ?? ''}:${JSON.stringify(record.face ?? null)}`;

const keyOf = (text: string): string => createHash('sha1').update(text).digest('hex');

const fromPhone = (request?: string): boolean => request?.startsWith(PHONE_REQUEST_PREFIX) === true;
const keepsActive = (request?: string): boolean => fromPhone(request) || request?.startsWith(RESYNC_REQUEST_PREFIX) === true;

const holds = (chat: Chat, mid: string): boolean => [...chat.record.items.flatMap((item) => (item.kind === ItemKind.User ? [item] : [])), ...chat.queue.map((entry) => entry.by ?? {})].some((each) => (each as { mids?: string[] }).mids?.includes(mid));

const introduced = (items: Item[]): boolean => items.some((item) => item.kind === ItemKind.User || item.kind === ItemKind.Peer);

const withRole = (role: string | null | undefined, items: Item[]): string | null => (role && !introduced(items) ? role : null);

export type ChatRecord = { id: string; agent: AcpId; slug?: string | null; parent?: string | null; role?: string | null; team?: string; group?: string; author?: string; archived?: boolean; title: string; named?: boolean; createdAt: number; updatedAt: number; sessionId: string | null; sessionIn?: string; forkOf?: string | null; mode: string | null; modes: ModeView[]; configs: ConfigView[]; chosen: Record<string, string>; startsOn?: string; items: Item[]; handoff?: string | null; usage?: ChatUsage | null; face?: FeegoLook; name?: string; logSeen?: number; memorySeen?: string; isolation?: Isolation; working?: true; cwd?: string; home?: string; undoIn?: Record<string, string>; pinned?: Record<string, string>; confined?: true; delegated?: true; compact?: CompactSetting };

export type ImportedChat = { agent: AcpId; title: string; items: Item[]; session: string | null; from: string | null; request?: string };

export enum StartKind { Opening = 'opening', NewChat = 'new-chat' }

export type ImageStore = { save: (pictures: Picture[]) => Promise<ImageRef[]>; read: (ref: ImageRef) => Promise<Picture | null>; release: (keep: ImageRef[]) => Promise<void>; trim: (keep: ImageRef[]) => Promise<void> };

export type ChatMeta = { id: string; agent: string; slug: string | null; author?: string; title: string; createdAt: number; updatedAt: number; face?: FeegoLook; name?: string; named?: boolean; role?: string | null; team?: string; model?: string; effort?: string; asked?: string[]; cwd?: string; free?: true };

export type StoredChat = ChatMeta & { archived?: boolean; archiveReason?: ArchiveReason };

export type ChatArchive = { save: (meta: ChatMeta, items: Item[]) => Promise<void>; note?: (metas: ChatMeta[]) => Promise<void>; adopt?: (metas: ChatMeta[], items: Record<string, Item[]>) => Promise<void>; shelve: (metas: ChatMeta[], items: Record<string, Item[]>) => Promise<void>; archive: (meta: ChatMeta, archived: boolean, items?: Item[]) => Promise<void>; forget?: (id: string) => Promise<void>; pathOf: (id: string) => string; read?: (id: string) => Promise<Item[]>; index?: () => Promise<Record<string, StoredChat>> };

export type ChatStore = { load: () => ChatRecord[]; save: (records: ChatRecord[]) => void };

type Chat = { record: ChatRecord; live: AgentSession | null; openAbort: AbortController | null; worksIn: string | null; openedIn: string | null; busy: boolean; opening: boolean; choosing?: AcpId; draft: boolean; watch: TurnWatch | null; settling: Promise<void>; turn: Turn | null; quiet: boolean; waiters: (() => void)[]; line: Promise<unknown>; idle: ReturnType<typeof setTimeout> | null; afterTurn: (() => void) | null; queue: Queued[]; draining: boolean; writing: Writing; interrupting: boolean; interrupted: boolean; refused: boolean; stepping: boolean; confined: boolean; elsewhere: boolean; unchecked: CheckAsk | null; checking: CheckAsk | null; later: { agent: AcpId; role: RoleStart | null } | null; published: Item[]; seq: number; log: Change<Item>[]; timed?: { since: number; context?: number; undo?: string; verdict?: TurnVerdict } };

const THINKING = 'thinking';
const IMPORT_KEPT = 'To take this import back, use Undo in the page toolbar. Later changes can stop it.';
const TURN_AWAY = 'This turn changed another version. Go back to it to undo.';
const TURN_GONE = 'This turn can no longer be undone.';
const INTERRUPTED_NOTE = 'Interrupted by a restart. It was not run again.';
const stoppedHelpers = (count: number): string => `Stopped ${count} ${count === 1 ? 'helper' : 'helpers'}.`;
const RESUME_NOTE = 'Your previous attempt stopped answering. The files you already wrote are still there. Check them and carry on from where you stopped.';
const STUCK_TEXT = 'Feega got stuck. Try again.';

const withFace = (record: ChatRecord): ChatRecord => (record.parent || record.face ? record : { ...record, face: lookForChat(record.id) });

const chatOf = (record: ChatRecord, opening: boolean): Chat => ({ record: withFace(record), live: null, openAbort: null, worksIn: null, openedIn: null, busy: false, opening, draft: false, watch: null, settling: Promise.resolve(), turn: null, quiet: false, waiters: [], line: Promise.resolve(), idle: null, afterTurn: null, queue: [], draining: false, writing: NOT_WRITING, interrupting: false, interrupted: false, refused: false, stepping: false, confined: record.confined === true, elsewhere: false, later: null, unchecked: null, checking: null, published: record.items, seq: 0, log: [] });

export type AiChatDeps = {
  keeper?: string;
  group?: { link: GroupLink; project: () => string };
  settingUp?: (slug: string | null) => boolean;
  root: () => string;
  env: () => AgentEnv;
  open: OpenAgent;
  confirmChange?: (paths: string[]) => Promise<boolean>;
  confirm: (question: string, yes: string) => Promise<boolean>;
  where: (dir: string) => string;
  view: () => string | null;
  adapters: Adapters;
  post: (message: ViewMessage) => unknown;
  write: (path: string, content: string, agent: string) => Promise<unknown>;
  review?: () => Promise<string | null>;
  roles?: () => Promise<string | null>;
  propose?: {
    write: (chat: string, agent: string, path: string, content: string, root: string) => Promise<WriteRoute>;
    settle: (chat: string, said: string) => Promise<Proposed | null>;
    begin?: (chat: string) => void;
    resume: (chat: string, proposal: string, root: string) => Promise<void>;
    read: (chat: string, path: string) => Promise<string | null>;
    explain: (proposal: string, findings: Finding[], why: string, root: string) => Promise<void>;
  };
  check?: (root: string, changes: ChangedFile[]) => Promise<Finding[]>;
  record: (path: string, before: string, after: string, agent: string) => Promise<void>;
  policy: { get: () => Policy; set: (policy: Policy) => void; runnerAuto?: () => void; stance?: (agent: string) => Stance };
  spend?: SpendGuard;
  approvalExpiryMs?: () => number;
  store: ChatStore;
  images: ImageStore;
  attachments?: (root: string, chat: string, files: Attached[]) => Promise<string[]>;
  removeAttachments?: (root: string, chat: string) => Promise<void>;
  now: () => number;
  newId: () => string;
  created: (chats: number, live: number) => void;
  configured: (category: string, value: string) => void;
  mcp: (chat: string, agent: AcpId, only?: boolean) => McpServerSpec[] | Promise<McpServerSpec[]>;
  agents: () => Promise<AgentDef[]>;
  projects?: () => string[] | Promise<string[]>;
  workspace?: (dir: string) => Promise<string | null>;
  free?: (dir: string) => boolean;
  reviewSkills?: () => void;
  skills?: (agent: AcpId, project: string) => Promise<string | null>;
  memory?: (slug: string | null) => Promise<string | null>;
  standing?: () => Promise<string | null>;
  showing?: () => boolean;
  archive?: ChatArchive;
  alerts: AlertSink;
  phone?: (event: PushEvent) => void;
  hide?: { feed: (chat: string, text: string, now: number) => string; end: (chat: string, now: number) => { rest: string } };
  runs?: ChatRuns;
  detached?: Pick<DetachedRuns, 'survey' | 'collect' | 'stop'>;
  idleMs: number;
  limitTickMs?: number;
  stall?: StallLimits;
  listed?: (agent: AcpId) => string[] | null;
  gateway?: () => Promise<GatewayAccess | null>;
  credits?: () => Promise<AiCredits | null>;
  loginStatus?: RunStatus;
  cliVersion?: (id: string) => string | undefined;
  startMs?: number;
  compact?: { get: () => CompactSettings; set: (settings: CompactSettings) => void };
  models?: { load: () => SavedProbes; save: (saved: SavedProbes) => void };
  costs?: Pick<CostStore, 'add' | 'count'>;
  limitsHeard?: (readings: Record<string, QuotaReading>) => void;
  helpers?: { get: () => Record<string, boolean>; set: (provider: string, allowed: boolean) => void };
  turns?: TurnStore;
};

const GATEWAY_ENV = { url: 'ANTHROPIC_BASE_URL', token: 'ANTHROPIC_AUTH_TOKEN' } as const;

const SOLD_MODELS = { ANTHROPIC_MODEL: 'claude-sonnet-5-6', ANTHROPIC_DEFAULT_OPUS_MODEL: 'claude-opus-5-6', ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude-sonnet-5-6', ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-5-5', ANTHROPIC_SMALL_FAST_MODEL: 'claude-haiku-5-5', CLAUDE_CODE_MAX_OUTPUT_TOKENS: '64000' } as const;

const SIGN_IN_FOR_FEEGA = 'Sign in to Feega to use Feega credits.';
const ONLY_FEEGA = 'Cloud runs on Feega credits. Choose Feega to go on.';

const PUSH_OF: Record<AlertKind, PushKind> = { [AlertKind.Finished]: PushKind.Finished, [AlertKind.Permission]: PushKind.Answer };

const FALLBACK_LOGIN = 'sign in to it in a terminal';

const LOGIN: Partial<Record<AcpId, string>> = {
  [AcpId.Claude]: 'run `claude`, then /login',
  [AcpId.Codex]: 'run `codex login`',
  [AcpId.Gemini]: 'run `gemini` and sign in',
  [AcpId.Cursor]: 'run `cursor-agent login`',
  [AcpId.Copilot]: 'run `copilot`, then /login'
};

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const currentName = (configs: ConfigView[], category: ConfigCategory): string | undefined => {
  const config = configs.find((each) => each.category === category);

  return config?.values.find((value) => value.id === config.current)?.name ?? config?.current;
};

const askedInstead = ({ pinned, configs }: ChatRecord): string[] =>
  Object.entries(pinned ?? {})
    .filter(([id, value]) => configs.find((config) => config.id === id)?.current !== value)
    .map(([, value]) => value);

const launchedOf = (record: ChatRecord): { model?: string; effort?: string; asked?: string[] } => {
  if (!record.parent) {
    return {};
  }
  const asked = askedInstead(record);

  return { model: currentName(record.configs, ConfigCategory.Model), effort: currentName(record.configs, ConfigCategory.Effort), ...(asked.length && { asked }) };
};

const lastLine = (items: ChatRecord['items']): string => {
  const said = items.findLast((item) => item.kind === ItemKind.Agent) as { text: string } | undefined;

  return (said?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, LAST_LINE_MAX);
};

const titleOf = (sent: string): string => {
  const text = plainOf(sent);

  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX).trimEnd()}…` : text;
};

const titleFor = (text: string, by?: Sender): string => {
  if (by?.task) {
    return titleOf(by.task.title);
  }

  return by?.origin === MessageOrigin.Feega ? '' : titleOf(text);
};

export function aiChat(deps: AiChatDeps) {
  const relay = creditsRelay({ gateway: async () => (await deps.gateway?.()) ?? null });
  let soldEdits: Record<string, number> = {};
  let marks = NO_MARKS;
  let soldEditsAt = Number.NEGATIVE_INFINITY;
  const epoch = randomUUID();
  const chats = new Map<string, Chat>();
  const delegating = new Set<string>();
  const starting = new Map<string, number>();
  const copying = new Map<string, Promise<boolean>>();
  const taken = new Set<string>();
  let active: string | null = null;
  let loaded = false;
  let identifiedKey: string | null = null;
  let identifiedStored: ReturnType<typeof storedIdentities> = new Map();

  const publish = (chat: Chat) => {
    if (chat.record.items === chat.published) {
      return;
    }
    const splice = changeBetween(chat.published, chat.record.items);
    chat.published = chat.record.items;
    if (!splice) {
      return;
    }
    const change = { seq: ++chat.seq, ...splice };
    chat.log = [...chat.log, change].slice(-CHANGES_KEPT);
    deps.post({ kind: ToView.AiChange, chat: chat.record.id, epoch, change });
  };

  const flush = () => chats.forEach(publish);

  const post = (message: ViewMessage) => (flush(), deps.post(message));

  const labelOf = (id: AcpId): string => acpAgents(deps.env()).find((a) => a.id === id)?.label ?? id;

  const turns = turnLog(deps.turns);

  const judged = (chat: Chat, verdict: TurnVerdict) => {
    if (chat.timed) {
      chat.timed.verdict = verdict;
      return;
    }
    turns.judge((each) => each.chat === chat.record.id && (verdict !== TurnVerdict.Retried || each.end !== TurnEnd.Done), verdict);
  };

  const logged = (chat: Chat, failed: boolean) => {
    const { timed, record } = chat;
    if (!timed) {
      return;
    }
    chat.timed = undefined;
    const { since, ...seen } = timed;
    const ran = (category: ConfigCategory) => record.configs.find((config) => config.category === category)?.current;
    const ended = failed ? TurnEnd.Failed : TurnEnd.Done;
    const end = chat.turn?.run.stopped ? TurnEnd.Stopped : ended;
    turns.add({ chat: record.id, provider: record.agent, model: ran(ConfigCategory.Model), effort: ran(ConfigCategory.Effort), helper: record.parent !== undefined, ms: deps.now() - since, end, ...seen });
  };

  const current = (): Chat | undefined => (active ? chats.get(active) : undefined);

  const target = (id?: string): Chat | undefined => (id === undefined ? current() : chats.get(id));

  const authorOf = (chat: Chat): string | undefined => chat.record.author ?? deps.keeper;

  const folderOf = (record: ChatRecord): string => record.cwd ?? record.home ?? deps.root();

  const metaFor = (record: ChatRecord): ChatMeta => {
    const cwd = folderOf(record);
    const free = deps.free?.(cwd) === true;

    return { ...metaOf(record), ...(free && { cwd, free: true as const }) };
  };

  const owned = (chat: Chat | undefined, author?: string): chat is Chat => chat !== undefined && (author === undefined || authorOf(chat) === author);

  const latestOwn = (author: string): Chat | undefined => [...chats.values()].filter((chat) => authorOf(chat) === author).sort((a, b) => b.record.updatedAt - a.record.updatedAt)[0];

  const ownChat = (id?: string, author?: string): Chat | undefined => {
    if (author === undefined) {
      return target(id);
    }
    if (id !== undefined) {
      const chat = chats.get(id);

      return owned(chat, author) ? chat : undefined;
    }
    const activeChat = current();

    return owned(activeChat, author) ? activeChat : latestOwn(author);
  };

  const idle = (chat: Chat) => {
    chat.busy = false;
    persist();
    state(chat);
  };

  const stateOf = (chat: Chat): AiState => (chat.opening ? AiState.Starting : chat.busy ? AiState.Busy : AiState.Ready);

  const live = (): Chat[] => [...chats.values()].filter((c) => c.live);

  const storedFor = (dir: string | undefined, records: ChatRecord[]): ReturnType<typeof storedIdentities> => {
    const key = `${dir ?? ''}\n${records.map((record) => record.id).sort().join('\n')}`;
    if (key !== identifiedKey) {
      identifiedKey = key;
      identifiedStored = storedIdentities(dir);
    }

    return identifiedStored;
  };

  const identify = (): boolean => {
    const chatsNow = [...chats.values()];
    const ready = chatsNow.filter((chat) => !chat.draft).map((chat) => chat.record);
    const drafts = chatsNow.filter((chat) => chat.draft).map((chat) => chat.record);
    const all = [...ready, ...drafts];
    const missing = ready.some((record) => record.name === undefined || record.face === undefined);
    if (!all.some((record) => record.name === undefined || record.face === undefined)) {
      return false;
    }
    const dir = chatsProject(deps.root())?.chats;
    const stored = storedFor(dir, all);
    for (const record of all) {
      const known = stored.get(record.id);
      if (known?.name) {
        record.name ??= known.name;
      }
      if (known?.face) {
        record.face ??= known.face;
      }
    }
    const identities = identifyRows(all);
    for (const record of all) {
      const one = identities.get(record.id);
      if (record.name === undefined) {
        record.name = one?.name;
      }
      if (record.face === undefined) {
        record.face = one?.face;
      }
    }

    return missing;
  };

  const saveIdentities = (): void => {
    const all = [...chats.values()]
      .filter((chat) => !chat.draft)
      .map((chat) => (chat.busy ? { ...chat.record, working: true as const } : chat.record))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    const live = all.slice(0, LIVE_CHATS);
    deps.store.save(live);
    if (live.length > 0) {
      void deps.archive?.note?.(live.map(metaFor))?.catch(() => undefined);
    }
  };

  const rowOf = (chat: Chat): ChatRow => {
    const author = authorOf(chat);

    return { id: chat.record.id, agent: chat.record.agent, slug: chat.record.slug ?? null, parent: chat.record.parent ?? null, title: chat.record.title, last: lastLine(chat.record.items), updatedAt: chat.record.updatedAt, createdAt: chat.record.createdAt, ...(chat.record.face && { face: chat.record.face }), ...(chat.record.name && { name: chat.record.name }), ...(chat.record.named && { named: true }), ...(author && { author }), ...(chat.record.archived && { archived: true }), running: chat.busy || delegating.has(chat.record.id), waiting: chat.record.items.some((item) => item.kind === ItemKind.Permission && item.answer === undefined), queued: chat.queue.length, cwd: homeOf(chat), ...(deps.free?.(homeOf(chat)) && { free: true as const }), ...(chat.record.compact && { compact: chat.record.compact }), ...launchedOf(chat.record) };
  };

  const rows = (): ChatRow[] => {
    if (identify()) {
      saveIdentities();
    }

    return [...chats.values()]
      .filter((chat) => !chat.draft)
      .sort((a, b) => b.record.updatedAt - a.record.updatedAt)
      .map(rowOf);
  };

  const openDraft = (author?: string): Chat | null => {
    const drafts = [...chats.values()].filter((chat) => chat.draft && !chat.record.items.length && authorOf(chat) === author);

    return drafts.at(-1) ?? null;
  };

  const postChats = () => {
    load();
    const activeChat = active ? chats.get(active) : undefined;
    const activeAuthor = activeChat ? authorOf(activeChat) : undefined;
    const draft = openDraft(activeAuthor) ?? [...chats.values()].filter((chat) => chat.draft && !chat.record.items.length).at(-1) ?? null;
    post({ kind: ToView.AiChats, chats: rows(), active, ...(draft && { draft: rowOf(draft) }) });
  };

  function postSubagents() {
    post({ kind: ToView.Subagents, subagents: subagents.list(), commands: subagents.commands() });
  }

  const subagents = subagentTracker(deps.now, () => postSubagents());

  const switcher = modelSwitch({
    chats: () => live().map((chat) => ({ id: chat.record.id, agent: chat.record.agent })),
    configs: (id) => chats.get(id)?.record.configs ?? [],
    moment: (id) => {
      const chat = chats.get(id);

      return { busy: chat?.busy ?? true, opening: chat?.opening ?? true, draining: chat?.draining ?? true, subagents: subagents.running(id) };
    },
    change: (id, config, value) => changeConfig(chats.get(id), config, value),
    announce: (id, upgrade) => post({ kind: ToView.AiUpgrade, upgrade, chat: id }),
    said: (id, text) => {
      const chat = chats.get(id);
      chat && deliver(chat, { kind: AgentEventKind.Notice, text });
    }
  });

  const filed = new Map<string, string>();
  const shelved = new Set<string>();

  function filing(all: ChatRecord[], past: ChatRecord[]) {
    const archive = deps.archive;
    if (!archive) {
      return;
    }
    const moving = past.filter((record) => !shelved.has(record.id));
    moving.forEach((record) => shelved.add(record.id));
    const changed = all.filter((record) => filed.get(record.id) !== signatureOf(record) && !moving.includes(record));
    changed.forEach((record) => filed.set(record.id, signatureOf(record)));
    const work = [...changed.map((record) => archive.save(metaFor(record), record.items)), ...(moving.length ? [archive.shelve(moving.map(metaFor), Object.fromEntries(moving.map((record) => [record.id, record.items])))] : [])];
    void Promise.all(work).catch(() => undefined);
  }

  const activeNow = (chat: Chat): boolean => chat.busy || chat.opening || delegating.has(chat.record.id) || starting.has(chat.record.id) || subagents.active(chat.record.id) || deps.runs?.working?.(chat.record.id) === true;

  const workingNow = (chat: Chat): boolean => chat.live !== null || activeNow(chat);

  async function diskRow(id: string): Promise<StoredChat | null> {
    const index = deps.archive?.index;
    if (!index) {
      return null;
    }
    const rows = await index().catch(() => ({} as Record<string, StoredChat>));

    return rows[id] ?? null;
  }

  const diskRecord = (row: StoredChat, items: Item[]): ChatRecord => ({
    id: row.id,
    agent: row.agent as AcpId,
    slug: row.slug ?? null,
    ...(row.role && { role: row.role }),
    ...(row.team && { team: row.team }),
    ...(row.author && { author: row.author }),
    ...(isPersonArchived(row) && { archived: true }),
    ...(row.face && { face: row.face }),
    ...(row.name && { name: row.name }),
    ...(row.named && { named: true }),
    title: row.title,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    sessionId: null,
    mode: null,
    modes: [],
    configs: [],
    chosen: {},
    home: deps.root(),
    ...(row.cwd && { cwd: row.cwd }),
    items,
    ...(items.length && { handoff: labelOf(row.agent as AcpId) })
  });

  async function diskChat(id: string, author?: string): Promise<Chat | null> {
    const read = deps.archive?.read;
    if (!read) {
      return null;
    }
    const row = await diskRow(id);
    if (!row) {
      return null;
    }
    if (!ownsChat(row.author, author, deps.keeper)) {
      return null;
    }
    const items = reopened(await read(id).catch(() => []));
    rememberAuthors([row]);
    const chat = chatOf(diskRecord(row, items), false);
    const env = deps.env();
    if (env.onlyFeega === true && !offered(env, chat.record.agent)) {
      moveToFeega(chat);
    }

    return chat;
  }

  async function trimLive(keep: string): Promise<void> {
    const archive = deps.archive;
    if (!archive) {
      return;
    }
    const all = [...chats.values()].filter((chat) => !chat.draft);
    const excess = all.length - LIVE_CHATS;
    if (excess <= 0) {
      return;
    }
    const idle = all.filter((chat) => chat.record.id !== keep && !workingNow(chat) && !pauseOf(chat.record.items)?.until).sort((a, b) => a.record.updatedAt - b.record.updatedAt).slice(0, excess);
    for (const chat of idle) {
      await archive.shelve([metaFor(chat.record)], { [chat.record.id]: chat.record.items }).catch(() => undefined);
      shelved.add(chat.record.id);
      unrest(chat);
      chat.live?.close();
      chat.live = null;
      chats.delete(chat.record.id);
      switcher.forget(chat.record.id);
    }
  }

  const persist = () => {
    flush();
    const all = [...chats.values()]
      .filter((c) => !c.draft)
      .map((c) => (c.busy ? { ...c.record, working: true as const } : c.record))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    const live = all.filter((record) => {
      const chat = chats.get(record.id);

      return !record.archived || (chat !== undefined && activeNow(chat));
    });
    filing(all, live.slice(LIVE_CHATS));
    deps.store.save(live.slice(0, LIVE_CHATS));
  };

  const unanswered = new Map<string, { chat: string; openedAt: number; timer: ReturnType<typeof setTimeout> }>();
  const permits = new Map<string, { chat: string; resolve: (allowed: boolean) => void }>();

  const closePermit = (id: string) => {
    const entry = permits.get(id);
    if (!entry) {
      return;
    }
    permits.delete(id);
    const chat = chats.get(entry.chat);
    if (chat) {
      chat.record.items = answered(chat.record.items, id, PERMIT_CANCELLED);
      deps.alerts.clear(entry.chat);
      postChats();
      if (chat.record.id === active) {
        snapshot(chat);
      }
    }
    entry.resolve(false);
  };

  const settled = (chat: string, permission: string) => {
    const key = approvalKey(chat, permission);
    clearTimeout(unanswered.get(key)?.timer);
    unanswered.delete(key);
  };

  const settledAll = (chat: string) => {
    [...unanswered.entries()].filter(([, one]) => one.chat === chat).forEach(([key]) => settled(chat, key.slice(chat.length + 1)));
    [...permits.entries()].filter(([, one]) => one.chat === chat).forEach(([id]) => closePermit(id));
  };

  const reconfirmed = async (chat: Chat, ask: { id: string; options: OptionView[] }, paths: string[]) => {
    if (!deps.confirmChange) {
      return;
    }
    const yes = await deps.confirmChange(paths);

    answer(ask.id, ask.options.find((option) => option.allows === yes && !option.always)?.id ?? null, chat.record.id);
  };

  const expired = (chat: Chat, permission: string) => {
    const ask = chat.record.items.find((item) => item.kind === ItemKind.Permission && item.id === permission && item.answer === undefined);
    if (ask?.kind !== ItemKind.Permission) {
      return;
    }
    answer(permission, ask.options.find((option) => !option.allows)?.id ?? null, chat.record.id);
    deliver(chat, { kind: AgentEventKind.Notice, text: `Nobody answered in ${waitText(deps.approvalExpiryMs?.() ?? DEFAULT_EXPIRY_MS)}. The approval expired and Feega denied it.` });
    persist();
    if (chat.record.id === active) {
      snapshot(chat);
    }
  };

  const waited = (chat: Chat, permission: string) => {
    const ttl = deps.approvalExpiryMs?.() ?? DEFAULT_EXPIRY_MS;
    const timer = setTimeout(() => expired(chat, permission), ttl);
    timer.unref?.();
    settled(chat.record.id, permission);
    unanswered.set(approvalKey(chat.record.id, permission), { chat: chat.record.id, openedAt: deps.now(), timer });
  };

  const unrest = (chat: Chat) => {
    if (chat.idle) {
      clearTimeout(chat.idle);
      chat.idle = null;
    }
  };

  const rest = (chat: Chat) => {
    unrest(chat);
    if (!chat.live || chat.busy || chat.opening || subagents.active(chat.record.id)) {
      return;
    }
    chat.idle = setTimeout(() => {
      chat.idle = null;
      if (chat.busy || chat.opening || subagents.active(chat.record.id)) {
        return;
      }
      chat.live?.close();
      chat.live = null;
    }, deps.idleMs);
    chat.idle.unref();
  };

  const halt = async (chat: Chat) => {
    const session = chat.live;
    chat.live = null;
    unrest(chat);
    settledAll(chat.record.id);
    subagents.ended(chat.record.id) && postSubagents();
    session?.stop();
    await deps.detached?.stop(chat.record.id);
  };

  const agentShown = (chat: Chat): AcpId => chat.choosing ?? chat.record.agent;

  const state = (chat: Chat, next: AiState = stateOf(chat)) => {
    rest(chat);
    post({ kind: ToView.AiState, state: next, agent: agentShown(chat), chat: chat.record.id, images: chat.live?.images ?? false });
    postChats();
    if (!chat.busy && !chat.opening) {
      chat.waiters.splice(0).forEach((wake) => wake());
    }
  };

  const queueView = (chat: Chat) => viewOf(chat.queue, reachesAtNextStep(deliveryOf(chat.live)));

  const postQueue = (chat: Chat) => post({ kind: ToView.AiQueue, queue: queueView(chat), chat: chat.record.id });

  const itemsSince = (chat: Chat, have?: Have): { items: Item[]; changes?: Change<Item>[] } => {
    const changes = have?.epoch === epoch ? changesSince(chat.log, chat.seq, have.seq) : null;

    return changes ? { items: [], changes } : { items: chat.record.items };
  };

  const snapshot = (chat: Chat | undefined, request?: string, have?: Have) => {
    flush();
    post(
      chat
        ? { kind: ToView.AiChat, request, chat: chat.record.id, agent: agentShown(chat), ...(authorOf(chat) && { author: authorOf(chat) }), state: stateOf(chat), ...itemsSince(chat, have), epoch, seq: chat.seq, ...(chat.record.id !== active && { elsewhere: true as const }), modes: chat.record.modes, mode: chat.record.mode, configs: chat.choosing ? [] : chat.record.configs, images: chat.live?.images ?? false, usage: chat.record.usage ?? null, queue: queueView(chat), upgrade: switcher.view(chat.record.id) }
        : { kind: ToView.AiChat, request, chat: null, state: AiState.Idle, items: [], modes: [], mode: null, configs: [] }
    );
  };

  const startFailed = new Set<string>();
  const probing = new Map<string, { reason: string; stop: AbortController }>();

  const refusals = new Map<string, string>();
  const failed = (reason: string, chat?: string) => (chat && refusals.set(chat, reason), chat && probing.has(chat) ? void (probing.get(chat)!.reason = reason) : post({ kind: ToView.AiEvent, event: { kind: AgentEventKind.Failed, reason }, chat, local: true }));

  const workdirOf = (chat: Chat): string | null => deps.runs?.dirOf(chat.record.id) ?? null;

  const rootOf = (chat: Chat): string => workdirOf(chat) ?? chat.record.cwd ?? chat.worksIn ?? deps.root();

  const homeOf = (chat: Chat): string => workdirOf(chat) ?? chat.record.cwd ?? chat.record.home ?? deps.root();
  const projectOf = (chat: Chat): string => chat.record.cwd ?? chat.record.home ?? deps.root();

  const foldersOf = (chat: Chat): string[] => {
    const project = projectOf(chat);

    return [chatAttachmentsDir(project, chat.record.id), artifactsDir(project)];
  };

  const artifactNoteOf = async (chat: Chat): Promise<string> => {
    const project = projectOf(chat);
    if (chat.live?.directories === true) {
      return artifactNote(artifactsDir(project), ArtifactPlace.Outside);
    }
    const local = await ensureLocalArtifacts(project);

    return artifactNote(local, ArtifactPlace.Project);
  };

  const elsewhere = (chat: Chat): boolean => rootOf(chat) !== deps.root();

  const otherProjects = async (): Promise<string[]> => ((await deps.projects?.()) ?? []).filter((project) => project !== deps.root());

  const worktreesOf = (chat: Chat): string[] => (workdirOf(chat) ? (deps.runs?.dirsOf?.(chat.record.id) ?? [rootOf(chat)]) : [rootOf(chat)]);

  const files = (chat: Chat, label: () => string, watch: () => TurnWatch | null): AgentFiles => ({
    read: async (path, from, count) => {
      const { root, rel } = placed([...worktreesOf(chat), ...(await otherProjects()), ...foldersOf(chat)], path);

      return slice((await deps.propose?.read(chat.record.id, rel)) ?? (await readFile(`${root}/${rel}`, 'utf8')), from, count);
    },
    write: async (path, content) => {
      const roots = worktreesOf(chat);
      const { root, rel } = placed([...roots, ...foldersOf(chat)], path);
      const own = roots.includes(root);
      if (!workdirOf(chat) && own && (await deps.propose?.write(chat.record.id, label(), rel, content, root)) === WriteRoute.Propose) {
        return;
      }
      if (own && !claimed(chat)) {
        throw new Error(SHARED_FOLDER_TAKEN);
      }
      if (workdirOf(chat) || elsewhere(chat) || !own) {
        await mkdir(dirname(join(root, rel)), { recursive: true });
        await writeFile(join(root, rel), content);
      } else {
        await deps.write(rel, content, label());
      }
      watch()?.wrote(rel, content);
    }
  });

  const recorded = async (chat: Chat) => {
    const watch = chat.watch;
    chat.watch = null;
    const said = answerOf(lastTurn(chat));
    const proposed = (await deps.propose?.settle(chat.record.id, said)) ?? null;
    if (workdirOf(chat)) {
      return;
    }
    try {
      const edited = (await watch?.settle()) ?? [];
      for (const { path, before, after } of elsewhere(chat) ? [] : edited) {
        await deps.record(path, before, after, labelOf(chat.record.agent));
      }
      if (watch && (!elsewhere(chat) || !chat.record.cwd)) {
        const files = watch.takeBack();
        await offerTakeBack(chat, files);
        !files && watch.imported() && noteKept(chat);
      }
      await checked(chat, proposed, watch?.changed() ?? [], said);
    } catch (error) {
      failed(error instanceof Error ? error.message : String(error), chat.record.id);
    }
  };

  const noteKept = (chat: Chat) => {
    chat.record.items = [...chat.record.items, { kind: ItemKind.Note, text: IMPORT_KEPT }];
    persist();
    snapshot(chat);
  };

  const lastTurn = (chat: Chat): Item[] => chat.record.items.slice(chat.record.items.map((item) => item.kind).lastIndexOf(ItemKind.User) + 1);

  const checked = async (chat: Chat, proposed: Proposed | null, written: ChangedFile[], said: string) => {
    const asked = chat.checking;
    chat.checking = null;
    const cutShort = chat.turn?.run.stopped || chat.interrupting || lastTurn(chat).some((item) => item.kind === ItemKind.Error);
    if (!deps.check || cutShort) {
      return;
    }
    const found = await deps.check(rootOf(chat), [...(proposed?.changes ?? []), ...written]);
    if (asked) {
      asked.proposal && (await deps.propose?.explain(asked.proposal, found, said, rootOf(chat)));
      return;
    }
    chat.unchecked = found.length ? { proposal: proposed?.proposal ?? null, findings: found } : null;
  };

  const marked = (chat: Chat, asked: Item, takeBack: string | undefined) => {
    chat.record.items = chat.record.items.map((item) => (item === asked ? { ...item, takeBack } : item));
    persist();
    snapshot(chat);
  };

  const offerTakeBack = async (chat: Chat, files: UndoFile[] | null) => {
    const asked = chat.record.items.findLast((item) => item.kind === ItemKind.User);
    if (!asked || files?.length === 0) {
      return;
    }
    const id = files && asked.takeBack === undefined ? `${TURN_ID}${chat.record.id}-${deps.now()}` : '';
    if (id) {
      await keepTurnUndo(rootOf(chat), id, files!);
      chat.record.undoIn = { ...chat.record.undoIn, [id]: rootOf(chat) };
    }
    id && chat.timed && (chat.timed.undo = id);
    marked(chat, asked, id);
  };

  const undoHome = (chat: Chat, id: string): string => chat.record.undoIn?.[id] ?? deps.root();

  const taking = new Set<string>();

  const takeBack = async <T extends { ok: true } | { ok: false; reason: string }>(chatId: string, id: string, apply: (files: UndoFile[]) => Promise<T>) => {
    const chat = chats.get(chatId);
    const asked = chat?.record.items.find((item) => item.kind === ItemKind.User && item.takeBack === id);
    if (!chat || !asked || !id || taking.has(id)) {
      return null;
    }
    taking.add(id);
    const home = undoHome(chat, id);
    const away = home !== deps.root();
    const files = away ? null : await readUndo(home, id);
    const out = files ? await apply(files) : { ok: false as const, reason: away ? TURN_AWAY : TURN_GONE };
    out.ok && turns.judge((each) => each.undo === id, TurnVerdict.Undone);
    if (out.ok || (!files && !away)) {
      marked(chat, asked, undefined);
      await dropUndo(home, id);
    }
    const last = chat.record.items.at(-1);
    if (!out.ok && !(last?.kind === ItemKind.Note && last.text === out.reason)) {
      chat.record.items = [...chat.record.items, { kind: ItemKind.Note, text: out.reason }];
      persist();
      snapshot(chat);
    }
    taking.delete(id);

    return out;
  };

  const folderOpened = () => {
    load();
    const isAway = (item: Item): boolean => item.kind === ItemKind.Note && item.text === TURN_AWAY;
    const told = [...chats.values()].filter((chat) => chat.record.items.some(isAway));
    told.forEach((chat) => (chat.record.items = chat.record.items.filter((item) => !isAway(item))));
    told.length && persist();
    told.filter((chat) => chat.record.id === active).forEach((chat) => snapshot(chat));
  };

  const dropTurns = (chat: Chat) => Promise.all(chat.record.items.map((item) => (item.kind === ItemKind.User && item.takeBack ? dropUndo(undoHome(chat, item.takeBack), item.takeBack) : null)));

  const runEnded = async (chat: Chat) => {
    if (!workdirOf(chat)) {
      return;
    }

    const turn = lastTurn(chat);
    const failure = turn.find((item) => item.kind === ItemKind.Error);
    const said = turn.flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : [])).join('\n\n').trim();
    const plan = turn.findLast((item) => item.kind === ItemKind.Plan);
    await deps.runs?.ended(chat.record.id, { summary: failure?.kind === ItemKind.Error ? failure.text : said, plan: plan?.kind === ItemKind.Plan ? plan.entries.map((entry) => entry.content) : [] });
  };

  const whoOf = ({ agent, role }: ChatRecord) => ({ agent, routine: role ?? ROUTINE_CHAT });

  const charged = (chat: Chat, tokens: number) => {
    const over = deps.spend?.spent(whoOf(chat.record), tokens) ?? null;
    if (over === null) {
      return;
    }
    void chat.live?.cancel();
    deliver(chat, { kind: AgentEventKind.Notice, text: over });
  };

  const saving = new Set<Promise<unknown>>();

  const unpictured = (event: AgentEvent): AgentEvent => {
    if (event.kind !== AgentEventKind.Tool || !event.tool.pictures?.length) {
      return event;
    }
    const { pictures, ...tool } = event.tool;
    const saved = deps.images.save(pictures);
    saving.add(saved);
    void saved.finally(() => saving.delete(saved));

    return { kind: AgentEventKind.Tool, tool };
  };

  const heard = (chat: Chat, raw: AgentEvent, at?: number, from?: AcpId) => {
    const event = unpictured(raw);
    if (event.kind !== AgentEventKind.Done && event.kind !== AgentEventKind.Failed) {
      deliver(chat, event, at, from);
      return;
    }
    if (moving.has(chat)) {
      return;
    }
    chat.settling = recorded(chat).then(() => deliver(chat, event, at, from));
  };

  const explained = (agent: AcpId, event: AgentEvent): AgentEvent => {
    if (event.kind !== AgentEventKind.Failed || event.reason === INTERRUPTED_LINE) {
      return event;
    }
    const info = acpAgents(deps.env()).find((a) => a.id === agent);
    const help = { label: info?.label ?? agent, install: info?.install ?? '', login: LOGIN[agent] ?? FALLBACK_LOGIN };

    const reason = agentErrorText(agentErrorClass(event.reason), event.reason, help);

    return { kind: AgentEventKind.Failed, reason, ...(reason !== event.reason && { covers: true }) };
  };

  const alertName = (record: ChatRecord): string => {
    if (record.parent) {
      return labelOf(record.agent);
    }
    if (record.named) {
      return record.title;
    }
    if (record.name) {
      return record.name;
    }
    const seats = [...chats.values()].filter((chat) => !chat.draft).map((chat) => ({ ...chat.record, title: '' }));

    return shownName(seats, record.id) || labelOf(record.agent);
  };

  const silenced = (chat: Chat, alert: Alert): boolean => chat.quiet && SILENCED.includes(alert.kind);

  const interruption = (chat: Chat, event: AgentEvent): AgentEvent => {
    if (!chat.interrupting || (event.kind !== AgentEventKind.Done && event.kind !== AgentEventKind.Failed)) {
      return event;
    }
    chat.interrupting = false;
    if (event.kind !== AgentEventKind.Done || event.reason !== CANCELLED) {
      return event;
    }
    chat.interrupted = true;

    return { kind: AgentEventKind.Done, reason: INTERRUPTED };
  };

  const guards = new Map<Chat, ReturnType<typeof stallGuard>>();
  const restarting = new Set<Chat>();
  const claims = new Set<Chat>();
  const exits = new Map<Chat, () => void>();
  const moving = new Map<Chat, number>();
  let guardSpeaking = false;

  const hidden = (id: string, event: AgentEvent): AgentEvent | null => {
    if (!deps.hide) {
      return event;
    }
    if (event.kind === AgentEventKind.Text) {
      const shown = deps.hide.feed(id, event.text, deps.now());

      return shown === '' && event.text !== '' ? null : { ...event, text: shown };
    }
    if (event.kind === AgentEventKind.Done || event.kind === AgentEventKind.Failed) {
      const { rest } = deps.hide.end(id, deps.now());
      const chat = chats.get(id);
      if (rest && chat) {
        const tail: AgentEvent = { kind: AgentEventKind.Text, text: rest };
        chat.record.items = transcribed(chat.record.items, tail);
        post({ kind: ToView.AiEvent, event: tail, chat: id });
      }
    }

    return event;
  };

  const deliver = (chat: Chat, raw: AgentEvent, at?: number, from?: AcpId) => {
    const { record } = chat;
    if (from && from !== record.agent && raw.kind === AgentEventKind.Config) {
      return;
    }
    if (restarting.has(chat) && (raw.kind === AgentEventKind.Done || raw.kind === AgentEventKind.Failed)) {
      return;
    }
    guardSpeaking || guards.get(chat)?.heard();
    const unhidden = interruption(chat, explained(record.agent, raw));
    const event = hidden(record.id, unhidden);
    if (!event) {
      return;
    }
    record.items = transcribed(record.items, event);
    record.logSeen = at ?? record.logSeen;
    if (event.kind === AgentEventKind.Modes) {
      record.modes = event.available;
      record.mode = event.current;
    }
    if (event.kind === AgentEventKind.Config) {
      record.configs = onlyListed(event.options, deps.listed?.(record.agent) ?? null);
      if (usesGateway(record.agent)) {
        record.configs = confines(chat) ? soldConfigs(record.configs, claudeEdits(soldEdits), null, marks) : soldConfigs(record.configs, soldEdits, elsewhereOf(pickOf(record)), marks);
      }
      switcher.seen({ id: record.id, agent: record.agent });
      record.configs.length > 0 && probes.seed(record.agent, record.configs);
    }
    if (event.kind === AgentEventKind.Usage) {
      const tokens = Math.max(0, event.used - (record.usage?.used ?? 0));
      record.usage = { used: event.used, size: event.size };
      chat.timed && (chat.timed.context = event.used);
      charged(chat, tokens);
    }
    event.kind === AgentEventKind.Permission && waited(chat, event.id);
    post({ kind: ToView.AiEvent, event: event.kind === AgentEventKind.Config && usesGateway(record.agent) ? { ...event, options: record.configs } : event, chat: record.id, agent: from ?? record.agent });
    event.kind === AgentEventKind.Permission && postChats();
    event.kind === AgentEventKind.Permission && event.rewrites && void reconfirmed(chat, event, event.rewrites);
    if (subagents.heard(record.id, event)) {
      postSubagents();
      rest(chat);
      void switchWhenIdle(chat);
    }
    chat.writing = writing(chat.writing, event);
    chat.busy && writesIn(rootOf(chat), event) && claimed(chat);
    if (isStep(event)) {
      atStep(chat);
    }
    const spot = toolPoint(record.slug ?? labelOf(record.agent), event, rootOf(chat));
    if (spot && rootOf(chat) === deps.root()) {
      post({ kind: ToView.AgentPoint, point: spot });
    }
    const doing = activityOf(record.id, rootOf(chat), event, deps.now());
    if (doing) {
      post({ kind: ToView.TreeActivity, activity: doing });
    }
    const alert = alertOf(event, () => ({ agent: alertName(record), title: record.title, project: basename(deps.root()), chat: record.id }));
    if (alert && !silenced(chat, alert)) {
      void deps.alerts.raise(alert);
      deps.phone?.({ kind: PUSH_OF[alert.kind], agent: alert.agent ?? labelOf(record.agent), chat: record.id, ...(record.named ? { title: record.title } : {}) });
    }
    if (event.kind === AgentEventKind.Done || event.kind === AgentEventKind.Failed) {
      logged(chat, event.kind === AgentEventKind.Failed);
      settledAll(record.id);
      deps.alerts.clear(record.id);
      chat.busy = false;
      claims.delete(chat);
      chat.refused = false;
      chat.live = event.kind === AgentEventKind.Failed ? null : chat.live;
      if (usesGateway(record.agent as AcpId)) {
        announceCredits();
      }
      pausedAtLimit(chat, raw);
      record.updatedAt = deps.now();
      persist();
      state(chat);
      deps.reviewSkills?.();
      const after = chat.afterTurn;
      chat.afterTurn = null;
      after?.();
      const later = chat.later;
      chat.later = null;
      later ? void switchAgent(later.agent, record.id, later.role).then(() => switchWhenIdle(chat)) : void switchWhenIdle(chat);
    }
  };

  const limits = quotaBook(deps.now);
  const limitTries = new Map<string, number>();
  let limitTimer: ReturnType<typeof setInterval> | null = null;

  const setPause = (chat: Chat, pause: Pause | null): void => {
    chat.record.items = withPause(chat.record.items, pause);
    snapshot(chat);
    persist();
  };

  function pausedAtLimit(chat: Chat, ended: AgentEvent): void {
    const { record } = chat;
    const tries = limitTries.get(record.id) ?? 0;
    limitTries.delete(record.id);
    if (ended.kind !== AgentEventKind.Failed || agentErrorClass(ended.reason) !== AgentErrorClass.RateLimited || record.parent || chat.turn?.run.stopped) {
      return;
    }
    const reset = resetOf(ended.reason, limits.all()[record.agent]?.quota?.windows ?? [], deps.now());
    setPause(chat, pauseAfter(tries, reset, deps.now()));
    watchLimits();
  }

  function watchLimits(): void {
    if (limitTimer) {
      return;
    }
    limitTimer = setInterval(resumeDue, deps.limitTickMs ?? LIMIT_TICK_MS);
    limitTimer.unref();
  }

  function stopLimits(): void {
    limitTimer && clearInterval(limitTimer);
    limitTimer = null;
  }

  function resumeDue(): void {
    const paused = [...chats.values()].filter((chat) => pauseOf(chat.record.items)?.until);
    if (paused.length === 0) {
      stopLimits();
      return;
    }
    paused.filter((chat) => !chat.record.archived && pauseOf(chat.record.items)!.until! <= deps.now()).forEach((chat) => void resumeLimited(chat));
  }

  async function resumeLimited(chat: Chat): Promise<void> {
    const pause = pauseOf(chat.record.items);
    if (!pause || chat.busy || chat.opening || chat.draining) {
      return;
    }
    const tries = pause.tries + 1;
    limitTries.set(chat.record.id, tries);
    try {
      await sendIn(chat, { text: RESUME_TEXT, context: null, images: [], by: { origin: MessageOrigin.Feega }, brief: LIMIT_NOTE, fromQueue: true });
    } catch (error) {
      failed(messageOf(error), chat.record.id);
    }
    if (pauseOf(chat.record.items) === pause) {
      setPause(chat, pauseAfter(tries, null, deps.now()));
    }
  }

  const quotas = async () => {
    const own = userLive().filter((chat) => !usesGateway(chat.record.agent));
    await limits.ask(own.flatMap(({ record, live }) => (live?.quota ? [{ agent: record.agent, read: live.quota }] : [])));

    return limits.all();
  };

  const userLive = (): Chat[] => live().filter((chat) => !probing.has(chat.record.id));

  const room = (): boolean => {
    if (userLive().length < MAX_LIVE) {
      return true;
    }
    const idle = userLive().find((c) => !c.busy && c.record.id !== active && !subagents.active(c.record.id));
    idle?.live?.close();
    if (idle) {
      idle.live = null;
    }
    return idle !== undefined;
  };

  const installed = async (chat: Chat, id: AcpId): Promise<boolean> => {
    if (deps.adapters.ready(id)) {
      return true;
    }
    chat.opening = true;
    state(chat);
    try {
      await deps.adapters.install(id);
      return true;
    } catch (error) {
      chat.opening = false;
      refusals.set(chat.record.id, messageOf(error));
      deliver(chat, { kind: AgentEventKind.Failed, reason: messageOf(error) });
      return false;
    }
  };

  function stanceOf(chat: Chat): Stance {
    const parent = chat.record.parent ? chats.get(chat.record.parent) : undefined;
    const own = deps.policy.stance?.(chat.record.agent) ?? deps.policy.get();
    const stance = parent ? stricter(rulesOf(own), rulesOf(stanceOf(parent))) : own;

    return chat.confined || deps.settingUp?.(chat.record.slug ?? null) ? { ...rulesOf(stance), confined: true } : stance;
  }

  const credits = async (): Promise<AiCredits | null> => {
    const found = (await deps.credits?.().catch(() => null)) ?? null;
    soldEdits = found?.edits ?? {};
    marks = { popular: found?.popular ?? [], fresh: found?.fresh ?? [] };
    soldEditsAt = deps.now();

    return found;
  };

  const editsFresh = async (): Promise<void> => {
    if (deps.now() - soldEditsAt >= EDITS_FRESH_MS) {
      await credits();
    }
  };

  const pickOf = ({ chosen, startsOn }: ChatRecord): Record<string, string> => ({ ...(startsOn && { [MODEL_CONFIG]: startsOn }), ...chosen });

  const confines = (chat: Chat): boolean => Boolean(rulesOf(stanceOf(chat)).confined);

  async function setStartingModel(chat: Chat): Promise<void> {
    const { record } = chat;
    const isNew = !record.sessionId && !record.configs.length && !record.parent;
    if (!isNew || confines(chat) || !usesGateway(record.agent) || pickOf(record)[MODEL_CONFIG]) {
      return;
    }
    await editsFresh();
    const model = startingModelOf({ cloud: deps.env().onlyFeega === true && runnable(deps.env(), AcpId.OpenCode), sold: soldEdits });
    model && (record.startsOn = model);
  }

  const elsewhereOf = (chosen: Record<string, string>): FeegaModel | null => {
    const model = otherMakerOf(chosen);

    return model && soldEdits[model.id] !== undefined ? model : null;
  };

  async function soldElsewhere(id: AcpId, chosen: Record<string, string>): Promise<FeegaModel | null> {
    if (!usesGateway(id)) {
      return null;
    }
    await editsFresh();

    return elsewhereOf(chosen);
  }

  async function launchFor(id: AcpId, adapted: boolean, chat: string, elsewhere: FeegaModel | null): Promise<Launch | null> {
    const launch = adapted ? deps.adapters.launch(id) : launchOf(id)!;
    if (!usesGateway(id)) {
      return launch;
    }
    if (!(await deps.gateway?.())) {
      return null;
    }

    const lease = await relay.lease(chat);
    if (elsewhere) {
      return { ...launchOf(AcpId.OpenCode)!, env: openCodeEnv(lease, elsewhere) };
    }

    return { ...launch, env: { ...launch.env, ...SOLD_MODELS, [GATEWAY_ENV.url]: lease.url, [GATEWAY_ENV.token]: lease.secret } };
  }

  async function connect(chat: Chat): Promise<boolean> {
    const { record } = chat;
    const agent = acpAgents(deps.env()).find((a) => a.id === record.agent);
    if (!agent) {
      return false;
    }
    if (!agent.installed) {
      failed(refusalFor(agent, deps.env()), record.id);
      return false;
    }
    if (agent.adapter && !(await installed(chat, agent.id))) {
      return false;
    }
    if (!room()) {
      failed(`${MAX_LIVE} chats are already working. Stop one or wait for it to finish.`, record.id);
      return false;
    }
    chat.opening = true;
    state(chat);
    const starting = new AbortController();
    chat.openAbort = starting;
    let startedLate = false;
    const giveUp = setTimeout(() => ((startedLate = true), starting.abort()), deps.startMs ?? START_MS);
    try {
      await setStartingModel(chat);
      const elsewhere = confines(chat) ? null : await soldElsewhere(agent.id, pickOf(record));
      const launch = await launchFor(agent.id, agent.adapter, record.id, elsewhere);
      if (!launch) {
        failed(SIGN_IN_FOR_FEEGA, record.id);
        return false;
      }
      if (starting.signal.aborted) {
        return false;
      }
      const limit = record.usage?.size ?? null;
      const { tokens } = resolveCompaction(effectiveSetting(deps.compact?.get() ?? NO_COMPACT, agent.id, record.compact), limit);
      const cwd = rootOf(chat);
      const resume = (record.sessionIn ?? cwd) === cwd ? record.sessionId : null;
      const folders = probing.has(record.id) ? [] : foldersOf(chat);
      await Promise.all(folders.map((folder) => mkdir(folder, { recursive: true })));
      const session = await deps.open(withCompaction(probing.has(record.id) ? { ...launch, env: { ...launch.env, ...NO_BROWSER_ENV } } : launch, agent.id, tokens, limit), {
        abort: AbortSignal.any([starting.signal, ...(probing.has(record.id) ? [probing.get(record.id)!.stop.signal] : [])]),
        ...(probing.has(record.id) && { probe: true as const }), chat: record.id, from: record.logSeen ?? 0, cwd, resume, fork: record.forkOf ?? null, preferred: elsewhere ? withoutModel(record.chosen) : record.chosen, mcp: await deps.mcp(record.id, record.agent, chat.confined), directories: [...(await otherProjects()), ...folders], ...(chat.confined && { denied: DENIED_TOOLS }), files: files(chat, () => agent.label, () => chat.watch), policy: () => stanceOf(chat), ...(!usesGateway(record.agent) && { onQuota: (quota) => (limits.heard(record.agent, quota), deps.limitsHeard?.(limits.all())), onCost: (cost) => deps.costs?.add(record.agent, cost) }), onTokens: (turn) => tally(deps.costs, record.agent, elsewhere !== null, turn), leftRulesOff: () => (deps.policy.runnerAuto?.(), post({ kind: ToView.AiPolicy, policy: deps.policy.get() })), lost: () => ((chat.live = null), state(chat)), emit: (event, at) => heard(chat, event, at, agent.id) });
      if (starting.signal.aborted) {
        session.stop();
        return false;
      }
      chat.live = session;
      chat.elsewhere = elsewhere !== null;
      chat.openedIn = cwd;
      const listedModel = listedSwitch(record.configs, deps.listed?.(record.agent) ?? null);
      if (listedModel) {
        await session.setConfig(listedModel.id, listedModel.value);
      }
      if (record.items.length && !session.resumed && !record.handoff) {
        record.handoff = agent.label;
      }
      record.sessionId = session.id;
      record.sessionIn = cwd;
      record.forkOf = null;
      if (startFailed.delete(agent.id)) {
        announceProviders();
      }
      return true;
    } catch (error) {
      if (starting.signal.aborted && !startedLate) {
        return false;
      }
      if (!probing.has(record.id)) {
        startFailed.add(agent.id);
        announceProviders();
      }
      failed(startedLate ? `${agent.label} did not start in ${Math.round((deps.startMs ?? START_MS) / 1000)} seconds. Choose another provider.` : error instanceof Error ? error.message : String(error), record.id);
      return false;
    } finally {
      clearTimeout(giveUp);
      chat.openAbort = null;
      opened(chat);
    }
  }

  const opened = (chat: Chat) => {
    chat.opening = false;
    chat.waiters.splice(0).forEach((wake) => wake());
  };

  const untilOpened = async (chat: Chat): Promise<void> => {
    while (chat.opening) {
      await new Promise<void>((wake) => chat.waiters.push(wake));
    }
  };

  async function warm(chat: Chat) {
    if (chat.opening) {
      return untilOpened(chat);
    }
    if (chat.live || chat.busy) {
      return;
    }
    const agent = acpAgents(deps.env()).find((a) => a.id === chat.record.agent);
    if (!agent?.installed) {
      return;
    }
    if (await connect(chat)) {
      persist();
      if (chat.record.id === active && !chat.draining) {
        snapshot(chat);
      }
    }
    state(chat);
  }

  const cutOff = new Set<string>();

  const noteCutOff = (chat: Chat, text: string) => {
    cutOff.delete(chat.record.id);
    chat.record.items = [...chat.record.items, { kind: ItemKind.Note, text, cutOff: true }];
    chat.record.id === active && snapshot(chat);
  };

  const noteIn = (chat: Chat, text: string) => {
    chat.record.items = [...chat.record.items, { kind: ItemKind.Note, text }];
    chat.record.id === active && snapshot(chat);
    persist();
  };

  function interrupted(child: Chat) {
    delete child.record.delegated;
    child.record.items = [...child.record.items, { kind: ItemKind.Note, text: INTERRUPTED_NOTE }];
    const parent = child.record.parent ? chats.get(child.record.parent) : undefined;
    parent && (parent.record.items = [...parent.record.items, { kind: ItemKind.Note, text: `${child.record.title} was interrupted by a restart and not run again.` }]);
  }

  function load() {
    if (loaded) {
      return;
    }
    loaded = true;
    const env = deps.env();
    const saved = deps.store.load();
    rememberAuthors(saved);
    saved.forEach(({ working, ...record }) => {
      if (working && !record.delegated) {
        cutOff.add(record.id);
      }
      const chat = chatOf({ home: deps.root(), ...record, items: reopened(record.items), configs: record.configs ?? [], chosen: record.chosen ?? {} }, false);
      if (env.onlyFeega === true && !offered(env, chat.record.agent)) {
        moveToFeega(chat);
      }
      chats.set(record.id, chat);
    });
    [...chats.values()].filter((each) => each.record.delegated).forEach(interrupted);
    watchLimits();
    const shown = rows();
    active = (shown.find((row) => !row.archived) ?? shown[0])?.id ?? null;
    void deps.archive?.adopt?.(saved.map(metaFor), Object.fromEntries(saved.map((record) => [record.id, record.items]))).catch(() => undefined);
  }

  const lastChosen = (agent: AcpId): Record<string, string> =>
    [...chats.values()]
      .map((c) => c.record)
      .filter((r) => r.agent === agent && Object.keys(r.chosen).length)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0]?.chosen ?? {};

  function created(asked: AcpId, role: RoleStart | null, cwd?: string, author?: string): Chat {
    load();
    const agent = offered(deps.env(), asked) ? asked : AcpId.Feega;
    const now = deps.now();
    const keeper = author ?? deps.keeper;
    const chat = chatOf({ id: deps.newId(), agent, slug: role?.slug ?? null, role: role?.prompt ?? null, team: role?.team, ...(keeper && { author: keeper }), title: '', createdAt: now, updatedAt: now, sessionId: null, mode: null, modes: [], configs: [], chosen: { ...lastChosen(agent) }, items: [], ...(cwd && { cwd }) }, true);
    chats.set(chat.record.id, chat);
    if (keeper) {
      void deps.archive?.save(metaFor(chat.record), []).catch(() => undefined);
    }

    return chat;
  }

  async function start(agent: AcpId, role: RoleStart | null = null, placed?: (chat: string) => void, request?: string, cwd?: string, author?: string): Promise<string | null> {
    const was = active;
    const chat = created(agent, role, cwd, author);
    placed?.(chat.record.id);
    active = fromPhone(request) ? active : chat.record.id;
    snapshot(chat, request);
    if (!(await connect(chat))) {
      if (!chat.record.items.length) {
        chats.delete(chat.record.id);
        switcher.forget(chat.record.id);
        active = was && chats.has(was) ? was : (rows()[0]?.id ?? null);
      }
      snapshot(request ? undefined : current(), request);
      postChats();
      return null;
    }
    persist();
    deps.created(chats.size, live().length);
    state(chat);

    return chat.record.id;
  }

  function hold(agent: AcpId, role: RoleStart | null = null, request?: string, cwd?: string, kind: StartKind = StartKind.Opening, author?: string): string {
    const waiting = fromPhone(request) && !cwd ? openDraft(author) : null;
    if (waiting && waiting.record.agent === agent && waiting.record.slug === (role?.slug ?? null)) {
      snapshot(waiting, request);
      return waiting.record.id;
    }
    const chat = created(agent, role, cwd, author);
    chat.draft = kind === StartKind.Opening;
    chat.opening = false;
    active = fromPhone(request) ? active : chat.record.id;
    snapshot(chat, request);
    persist();
    postChats();
    state(chat);

    return chat.record.id;
  }

  async function importChat({ agent, title, items, session, from, request }: ImportedChat, author?: string) {
    const chat = created(agent, null, undefined, author);
    const fork = chat.record.agent === agent ? session : null;
    Object.assign(chat.record, { title, items, sessionId: null, forkOf: fork, handoff: fork === null ? from : null });
    active = fromPhone(request) ? active : chat.record.id;
    snapshot(chat, request);
    await connect(chat);
    persist();
    deps.created(chats.size, live().length);
    postChats();
    state(chat);
  }

  const toAdoptedItem = (item: AdoptItem, images?: ImageRef[]): Item =>
    item.role === 'user' ? { kind: ItemKind.User, text: item.text, context: null, ...(images?.length && { images }), mids: [item.mid] } : { kind: ItemKind.Agent, text: item.text };

  const freshItems = (chat: Chat, items: AdoptItem[]): AdoptItem[] => {
    const kept: AdoptItem[] = [];
    let skipReply = false;

    for (const item of items) {
      if (item.role === 'user') {
        skipReply = holds(chat, item.mid);
        if (!skipReply) {
          kept.push(item);
        }
        continue;
      }

      if (!skipReply) {
        kept.push(item);
      }
    }

    return kept;
  };

  const appendIdle = async (chat: Chat, agent: AcpId, items: AdoptItem[], request?: string, refs?: WeakMap<AdoptItem, ImageRef[]>): Promise<void> => {
    await untilIdle(chat);
    if (chats.has(chat.record.id)) {
      appendAdopted(chat, agent, items, request, refs);
    }
  };

  const appendAdopted = (chat: Chat, agent: AcpId, items: AdoptItem[], request?: string, refs?: WeakMap<AdoptItem, ImageRef[]>): string => {
    const fresh = freshItems(chat, items);
    if (fresh.length === 0) {
      snapshot(chat, request);

      return chat.record.id;
    }

    chat.record.items = [...chat.record.items, ...fresh.map((item) => toAdoptedItem(item, refs?.get(item)))];
    chat.record.handoff = labelOf(agent);
    chat.record.updatedAt = deps.now();
    persist();
    snapshot(chat, request);
    postChats();
    state(chat);

    return chat.record.id;
  };

  const adoptedIn = (items: AdoptItem[], targetChat?: string, author?: string): Chat | undefined => {
    const wanted = targetChat === undefined ? undefined : chats.get(targetChat);
    if (wanted?.record.agent === AcpId.Feega && owned(wanted, author)) {
      return wanted;
    }

    return [...chats.values()].find((chat) => owned(chat, author) && items.some((item) => item.role === 'user' && holds(chat, item.mid)));
  };

  function adoptWith(agent: AcpId, items: AdoptItem[], refs: WeakMap<AdoptItem, ImageRef[]> | undefined, request?: string, cwd?: string, targetChat?: string, author?: string): string {
    load();
    const known = adoptedIn(items, targetChat, author);
    if (known) {
      if ((known.busy || known.opening) && freshItems(known, items).length > 0) {
        void appendIdle(known, agent, items, request, refs);

        return known.record.id;
      }

      return appendAdopted(known, agent, items, request, refs);
    }

    const chat = created(agent, null, cwd, author);
    chat.opening = false;
    Object.assign(chat.record, { title: titleOf(items[0].text), items: items.map((item) => toAdoptedItem(item, refs?.get(item))), handoff: labelOf(agent) });
    persist();
    snapshot(chat, request);
    deps.created(chats.size, live().length);
    postChats();
    state(chat);

    return chat.record.id;
  }

  function adopt(agent: AcpId, items: AdoptItem[], request?: string, cwd?: string, targetChat?: string, author?: string): string {
    return adoptWith(agent, items, undefined, request, cwd, targetChat, author);
  }

  async function adoptPictures(agent: AcpId, items: AdoptItem[], request?: string, cwd?: string, targetChat?: string, author?: string): Promise<string> {
    const refs = new WeakMap<AdoptItem, ImageRef[]>();
    const posted: { ref: ImageRef; data: string }[] = [];
    for (const item of items) {
      if (item.role !== 'user') {
        continue;
      }
      const pictures = item.images;
      if (!pictures?.length) {
        continue;
      }
      const saved = await deps.images.save(pictures);
      refs.set(item, saved);
      saved.forEach((ref, at) => posted.push({ ref, data: pictures[at]!.data }));
    }
    const id = adoptWith(agent, items, refs, request, cwd, targetChat, author);
    posted.forEach(({ ref, data }) => post({ kind: ToView.AiImageData, ...ref, chat: id, data }));

    return id;
  }

  async function switchAgent(agent: AcpId, id?: string, role: RoleStart | null = null, author?: string) {
    const chat = ownChat(id, author);
    if (!chat) {
      if (id !== undefined && author !== undefined) {
        return;
      }
      await start(agent, null, undefined, undefined, undefined, author);
      return;
    }
    const { record } = chat;
    const written = record.items.length > 0;
    if (chat.busy) {
      chat.later = { agent, role };
      return;
    }
    if (agent === record.agent && (role?.slug ?? null) === (record.slug ?? null)) {
      chat.choosing = undefined;
      state(chat);
      return;
    }
    chat.choosing = agent;
    state(chat);
    await untilOpened(chat);
    if (chat.choosing !== agent) {
      return;
    }
    chat.opening = true;
    await halt(chat).finally(() => opened(chat));
    chat.choosing = undefined;
    agent !== record.agent && judged(chat, TurnVerdict.Switched);
    Object.assign(record, { handoff: written ? labelOf(record.agent) : null, agent, slug: role?.slug ?? null, role: role?.prompt ?? null, team: role?.team, sessionId: null, mode: null, modes: [], configs: [], usage: null, chosen: { ...lastChosen(agent) }, updatedAt: deps.now() });
    if (written) {
      record.items = [...record.items, { kind: ItemKind.Note, text: SWITCHED(role?.name ?? labelOf(agent)) }];
    }
    snapshot(chat);
    persist();
    postChats();
    const warming = warm(chat);
    if (!written) {
      await warming;
    }
  }

  const defaultAgent = (): AcpId => acpAgents(deps.env()).find((agent) => agent.installed)?.id ?? AcpId.Feega;

  const newOwnChat = (author: string, run?: AcpId): Chat => {
    const agent = run ?? latestOwn(author)?.record.agent ?? current()?.record.agent ?? defaultAgent();
    const chat = created(agent, null, undefined, author);
    chat.opening = false;
    active = chat.record.id;
    snapshot(chat);
    persist();
    postChats();
    state(chat);

    return chat;
  };

  const restore = async (chat: Chat): Promise<boolean> => {
    if (!chat.record.archived) {
      return false;
    }
    delete chat.record.archived;
    await deps.archive?.archive(metaFor(chat.record), false).catch(() => undefined);

    return true;
  };

  async function send(text: string, context: string | null, images: Picture[] = [], id?: string, by?: Sender, files: Attached[] = [], brief?: string, heard?: () => void, author?: string, run?: AcpId): Promise<Outcome> {
    const chat = ownChat(id, author) ?? (id === undefined && author !== undefined ? newOwnChat(author, run) : undefined);
    if (!chat) {
      failed(NOT_STARTED);
      return { error: NOT_STARTED };
    }
    if (await restore(chat)) {
      persist();
      postChats();
    }

    const mention = mentionOf(text, viewAgents().filter((each) => each.installed && each.helpers !== false).map((each) => each.id));
    const mids = by?.mids ?? [];
    if (mids.some((mid) => taken.has(mid) || holds(chat, mid))) {
      return { reply: QUEUED_REPLY };
    }
    const input = { text, context, images, files, by, brief: mention ? [brief, mentionHint(mention)].filter(Boolean).join('\n') : brief, heard };

    return inFlight(mids, () => (chat.busy || chat.draining ? midTurn(chat, input) : sendIn(chat, withQueue(chat, input))));
  }

  async function inFlight<T>(mids: string[], work: () => Promise<T>): Promise<T> {
    mids.forEach((mid) => taken.add(mid));
    try {
      return await work();
    } finally {
      mids.forEach((mid) => taken.delete(mid));
    }
  }

  const withQueue = (chat: Chat, input: Input): Input => {
    if (chat.queue.length === 0) {
      return input;
    }
    const all = merged([...chat.queue, { id: '', ...input, files: input.files ?? [] }])!;
    chat.queue = [];
    postQueue(chat);

    return { ...all, fromQueue: true };
  };

  const steered = async (chat: Chat, input: Input): Promise<boolean> => {
    const session = chat.live;
    const { record } = chat;
    if (!session?.steer) {
      return false;
    }
    const { body } = await bodyOf(chat, input);
    const refs = await deps.images.save(input.images);
    session.flush?.();
    record.items = said(record.items, input.text, input.context, refs, input.by);
    const sent = record.items.at(-1)!;
    const injected = await session.steer(await framed(chat, body), input.images);
    if (!injected) {
      record.items = record.items.filter((item) => item !== sent);

      return false;
    }
    record.updatedAt = deps.now();
    refs.forEach((ref, i) => post({ kind: ToView.AiImageData, ...ref, ...(authorOf(chat) && { chat: chat.record.id }), data: input.images[i]!.data }));
    persist();
    if (record.id === active) {
      snapshot(chat);
    }

    return true;
  };

  const MID_TURN: Record<Delivery, (chat: Chat, input: Input) => Promise<boolean>> = {
    [Delivery.Steer]: (chat, input) => steered(chat, input).catch(() => false),
    [Delivery.Interrupt]: async () => false,
    [Delivery.AfterTurn]: async () => false
  };

  const steerQueued = async (chat: Chat): Promise<boolean> => {
    const sent = chat.queue;
    const all = merged(sent);
    if (!all || !(await steered(chat, all).catch(() => false))) {
      chat.refused = true;

      return false;
    }
    chat.queue = chat.queue.filter((entry) => !sent.includes(entry));
    postQueue(chat);

    return true;
  };

  const interrupt = async (chat: Chat, calm: boolean): Promise<void> => {
    if (!calm || !chat.live) {
      return;
    }
    chat.interrupting = true;
    await chat.live.cancel().catch(() => {
      chat.interrupting = false;
    });
  };

  const AT_STEP: Record<Delivery, (chat: Chat, calm: boolean) => Promise<void>> = {
    [Delivery.Steer]: async (chat, calm) => {
      if (!(await steerQueued(chat))) {
        await interrupt(chat, calm);
      }
    },
    [Delivery.Interrupt]: interrupt,
    [Delivery.AfterTurn]: async () => undefined
  };

  const atStep = (chat: Chat) => {
    if (!chat.busy || chat.queue.length === 0 || chat.interrupting || chat.stepping) {
      return;
    }
    const calm = chat.writing.size === 0 && !subagents.running(chat.record.id);
    const delivery = chat.refused ? Delivery.Interrupt : deliveryOf(chat.live);
    chat.stepping = true;
    void AT_STEP[delivery](chat, calm)
      .catch(() => undefined)
      .finally(() => {
        chat.stepping = false;
      });
  };

  async function midTurn(chat: Chat, input: Input): Promise<Outcome> {
    if (await MID_TURN[deliveryOf(chat.live)](chat, input)) {
      return { reply: QUEUED_REPLY };
    }
    if (!chat.busy && !chat.draining) {
      return sendIn(chat, withQueue(chat, input));
    }
    chat.queue = enqueue(chat.queue, { id: randomUUID(), text: input.text, context: input.context, images: input.images, files: input.files ?? [], by: input.by, brief: input.brief });
    postQueue(chat);

    return { reply: QUEUED_REPLY };
  }

  async function switchWhenIdle(chat: Chat) {
    if (!switcher.waiting(chat.record.id) || chat.busy || chat.opening || chat.draining) {
      return;
    }
    chat.draining = true;
    try {
      await switcher.idle(chat.record.id);
      await drain(chat);
    } finally {
      chat.draining = false;
    }
  }

  async function drain(chat: Chat) {
    await switcher.between(chat.record.id);
    while ((chat.unchecked || chat.queue.length > 0 || chat.interrupted) && chat.live && !chat.busy) {
      const unchecked = chat.unchecked;
      if (unchecked) {
        chat.unchecked = null;
        await turnIn(chat, { ...checkAsk(unchecked), images: [], context: null, by: { origin: MessageOrigin.Feega }, check: unchecked });
        continue;
      }
      const all = merged(chat.queue) ?? { text: RESUME_TEXT, context: null, images: [], files: [] };
      const brief = chat.interrupted ? [INTERRUPT_NOTE, all.brief].filter(Boolean).join('\n\n') : all.brief;
      chat.interrupted = false;
      chat.queue = [];
      postQueue(chat);
      await inFlight(all.by?.mids ?? [], () => turnIn(chat, { ...all, ...(brief && { brief }), fromQueue: true }));
    }
  }

  async function sendIn(chat: Chat, input: Input): Promise<Outcome> {
    chat.draining = true;
    try {
      const outcome = await turnIn(chat, input);
      await drain(chat);

      return outcome;
    } finally {
      chat.draining = false;
    }
  }

  const editQueued = (id: string, text: string, chat?: string, author?: string) => {
    const found = ownChat(chat, author);
    if (found) {
      found.queue = edited(found.queue, id, text);
      postQueue(found);
    }
  };

  const removeQueued = (id: string, chat?: string, author?: string) => {
    const found = ownChat(chat, author);
    if (found) {
      found.queue = removed(found.queue, id);
      postQueue(found);
    }
  };

  const freshTurn = (chat: Chat): Turn => ({ run: { messages: 0, stopped: false }, chain: [chat.record.slug ?? chat.record.id], chats: [chat.record.id] });

  async function remembered(record: ChatRecord, starting: boolean): Promise<string | null> {
    const memory = (await deps.memory?.(record.slug ?? null)) ?? null;
    if (memory === null || (!starting && keyOf(memory) === record.memorySeen)) {
      return null;
    }
    record.memorySeen = keyOf(memory);

    return memory;
  }

  async function framed(chat: Chat, body: string): Promise<string> {
    const { record } = chat;
    const roster = record.slug ? teamRoster(await deps.agents(), record.slug) : (record.team ?? '');
    const update = roster !== (record.team ?? '') ? teamUpdate(roster) : null;
    record.team = roster;

    const starting = record.handoff || !introduced(record.items);
    const mates = group ? groupRoster(await group.roster(record.id)) : '';
    const regrouped = mates === (record.group ?? '') ? null : groupUpdate(mates);
    const grouped = starting ? mates || null : regrouped;
    record.group = mates;
    const workspace = starting ? await deps.workspace?.(rootOf(chat)) : null;
    const note = starting && deps.workspace ? await artifactNoteOf(chat) : null;
    const skills = starting ? await deps.skills?.(record.agent, rootOf(chat)) : null;
    if (record.handoff) {
      await deps.archive?.save(metaFor(record), record.items).catch(() => undefined);
    }
    const earlier = record.handoff ? handoffPrompt(record.handoff, record.items, deps.archive?.pathOf(record.id) ?? null) : null;
    const memory = await remembered(record, Boolean(starting));
    const standing = (await deps.standing?.()) || null;
    const role = record.handoff ? record.role : withRole(record.role, record.items);
    record.handoff = null;

    return [role, memory, standing, workspace, note, skills, update, grouped, earlier, body].filter((part) => part !== null && part !== undefined).join('\n\n');
  }

  const outcomeOf = (chat: Chat, items: Item[]): Outcome => {
    const failure = items.find((item) => item.kind === ItemKind.Error);
    if (chat.turn?.run.stopped) {
      return { error: STOPPED_TEXT };
    }
    if (failure?.kind === ItemKind.Error) {
      return { error: failure.text };
    }
    const text = items.flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : [])).join('\n\n').trim();

    return { reply: text || NO_REPLY_TEXT };
  };

  const answerOf = (turn: Item[]) => turn.flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : [])).join('\n\n');

  const hitContextLimit = (turn: Item[]): boolean => {
    const failure = turn.find((item) => item.kind === ItemKind.Error);

    return failure?.kind === ItemKind.Error && agentErrorClass(failure.text) === AgentErrorClass.ContextLimit;
  };

  async function movedOut(chat: Chat, body: string, images: Picture[], from: number): Promise<Outcome> {
    const { record } = chat;
    const shared = rootOf(chat);
    const sentAt = moving.get(chat) ?? from;
    restarting.add(chat);
    try {
      await halt(chat);
      await chat.watch?.settle();
      chat.watch = null;
      await putBackEdits(shared, record.items.slice(sentAt));
      const copied = await ownCopy(chat, lastAsk(chat)).catch(() => false);
      copied ? deps.runs?.began(record.id) : claims.add(chat);
      record.sessionId = null;
      record.handoff = labelOf(record.agent);
      moving.delete(chat);
      if (chat.turn?.run.stopped || !(await connect(chat))) {
        return await movedNowhere(chat);
      }
    } finally {
      moving.delete(chat);
      restarting.delete(chat);
    }
    const prompted = await framed(chat, body);
    if (chat.turn?.run.stopped) {
      return movedNowhere(chat);
    }

    return sentAnew(chat, body, prompted, images, from);
  }

  async function movedNowhere(chat: Chat): Promise<Outcome> {
    idle(chat);
    await runEnded(chat);

    return { error: chat.turn?.run.stopped ? STOPPED_TEXT : `${labelOf(chat.record.agent)} could not start.` };
  }

  const lastAsk = (chat: Chat): string => {
    const asked = chat.record.items.findLast((item) => item.kind === ItemKind.User);

    return asked?.kind === ItemKind.User ? asked.text : chat.record.title;
  };

  async function sentAnew(chat: Chat, body: string, prompted: string, images: Picture[], from: number): Promise<Outcome> {
    const session = chat.live;
    if (!session) {
      idle(chat);
      return { error: `${labelOf(chat.record.agent)} was closed.` };
    }

    chat.watch = workdirOf(chat) ? null : turnWatch(rootOf(chat));
    await chat.watch?.begin();
    await sendWatched(chat, session, prompted, images);
    if (moving.has(chat)) {
      return movedOut(chat, body, images, from);
    }
    await chat.settling;
    await runEnded(chat);

    return outcomeOf(chat, chat.record.items.slice(from));
  }

  async function compactRetry(chat: Chat, body: string, images: Picture[], from: number): Promise<Outcome> {
    const { record } = chat;
    const compactTool = { id: `compact-${record.id}`, title: COMPACT_TITLE, kind: COMPACT_KIND, status: ToolStatus.Running, diffs: [] };

    record.items = record.items.slice(0, from).concat(record.items.slice(from).filter((item) => item.kind !== ItemKind.Error));
    chat.busy = true;
    if (record.id === active) {
      snapshot(chat);
    }
    deliver(chat, { kind: AgentEventKind.Tool, tool: compactTool });
    state(chat);

    await halt(chat);
    record.sessionId = null;
    record.handoff = labelOf(record.agent);

    if (!(await connect(chat))) {
      deliver(chat, { kind: AgentEventKind.Tool, tool: { ...compactTool, status: ToolStatus.Failed } });
      idle(chat);
      await runEnded(chat);

      return { error: `${labelOf(record.agent)} could not start.` };
    }

    const prompted = await framed(chat, body);
    const retryFrom = record.items.length;
    deliver(chat, { kind: AgentEventKind.Tool, tool: { ...compactTool, status: ToolStatus.Done } });

    return sentAnew(chat, body, prompted, images, retryFrom);
  }

  const movedNote = (chat: Chat): string | null => (chat.openedIn === null || chat.openedIn === rootOf(chat) ? null : `The person now looks at another version of the project, in ${rootOf(chat)}. Work there with full paths, and leave ${chat.openedIn} as it is.`);

  const versionNote = (chat: Chat, context: string | null): string | null => {
    const version = context ? versionFrom(context) : null;
    if (!version || version.folder === rootOf(chat)) {
      return null;
    }

    return `The person was looking at ${versionLine(version)}; this chat works in ${rootOf(chat)}; if the element exists only there, make the change there; if it is not clear which version they mean, ask before changing.`;
  };

  async function bodyOf(chat: Chat, { text: typed, context, files = [], peer, brief }: Input): Promise<{ text: string; body: string }> {
    const mentions = files.length ? ((await deps.attachments?.(projectOf(chat), chat.record.id, files)) ?? []) : [];
    const text = [...mentions, typed].join('\n\n');
    const body = peer ? peerPrompt(PEER_PREFIX[peer.kind], peer.from.name, text) : [context ? `${context}\n${deps.where(rootOf(chat))}` : null, deps.free?.(rootOf(chat)) ? null : deps.view(), await deps.review?.(), await deps.roles?.() ?? null, workdirOf(chat) && (await deps.runs?.missing?.(rootOf(chat)) ?? null), movedNote(chat), versionNote(chat, context), brief ?? null, text].filter((part) => part !== null).join('\n\n');

    return { text, body };
  }

  function sendWatched(chat: Chat, session: AgentSession, prompted: string, images: Picture[]): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let generation = 0;
      chat.timed = { since: deps.now() };
      const end = (done: () => void) => {
        guards.get(chat)?.stop();
        guards.delete(chat);
        exits.delete(chat);
        done();
      };
      const sentAt = chat.record.items.length;
      exits.set(chat, () => {
        generation++;
        moving.set(chat, sentAt);
        end(resolve);
      });
      const run = (next: AgentSession, text: string) => {
        const mine = ++generation;
        next.send(text, images).then(
          () => mine === generation && end(resolve),
          (error) => mine === generation && end(() => reject(error))
        );
      };
      const guard = stallGuard({
        limits: deps.stall ?? DEFAULT_LIMITS,
        clock: Date.now,
        turn: () => {
          const running = chat.record.items.findLast((item) => item.kind === ItemKind.Tool && item.tool.status === ToolStatus.Running);

          return {
            waiting: chat.record.items.some((item) => item.kind === ItemKind.Permission && item.answer === undefined),
            toolRunning: running !== undefined,
            doing: running?.kind === ItemKind.Tool ? running.tool.title : THINKING
          };
        },
        quiet: (doing) => {
          guardSpeaking = true;
          deliver(chat, { kind: AgentEventKind.Notice, text: `Still working on: ${doing}` });
          guardSpeaking = false;
        },
        restart: async () => {
          generation++;
          restarting.add(chat);
          chat.live?.close();
          chat.live = null;
          const reopened = await connect(chat);
          restarting.delete(chat);
          const next = chat.live as AgentSession | null;
          if (!reopened || !next) {
            return false;
          }
          run(next, `${prompted}\n\n${RESUME_NOTE}`);

          return true;
        },
        stuck: () => {
          generation++;
          restarting.add(chat);
          chat.live?.close();
          restarting.delete(chat);
          deliver(chat, { kind: AgentEventKind.Failed, reason: STUCK_TEXT });
          end(resolve);
        }
      });
      guards.set(chat, guard);
      run(session, prompted);
    });
  }

  const kept = (chat: Chat, items: Item[], why: string): void => {
    chat.record.items = items;
    deliver(chat, { kind: AgentEventKind.Notice, text: why });
    persist();
  };

  async function turnIn(chat: Chat, input: Input, tried: string[] = []): Promise<Outcome> {
    const { id } = chat.record;
    starting.set(id, (starting.get(id) ?? 0) + 1);
    try {
      return await runTurn(chat, input, tried);
    } finally {
      const left = starting.get(id)! - 1;
      left ? starting.set(id, left) : starting.delete(id);
    }
  }

  async function runTurn(chat: Chat, { text: typed, context, images, files = [], peer, by, brief, heard, fromQueue, check }: Input, tried: string[]): Promise<Outcome> {
    const { record } = chat;
    chat.draft = false;
    await restore(chat);
    const capped = tried.length === 0 ? (deps.spend?.admit(whoOf(record)) ?? null) : null;
    if (capped !== null) {
      deliver(chat, { kind: AgentEventKind.Notice, text: capped });
      persist();

      return { error: capped };
    }
    const copied = tried.length === 0 ? await copiedForTurn(chat, typed, check) : false;
    let resumedFresh = !chat.live;
    chat.unchecked = null;
    chat.checking = check ?? null;
    if (tried.length === 0) {
      chat.worksIn = deps.root();
      chat.record.home = chat.worksIn;
      deps.propose?.begin?.(record.id);
    }
    check?.proposal && (await deps.propose?.resume(chat.record.id, check.proposal, rootOf(chat)));
    await untilOpened(chat);
    await isolate(chat, typed);
    if (copied && chat.live && chat.openedIn !== rootOf(chat)) {
      await halt(chat);
      resumedFresh = true;
    }
    const refs = await deps.images.save(images);
    refusals.delete(record.id);
    if (chat.elsewhere && confines(chat)) {
      await halt(chat);
    }
    if (!chat.live && !(await connect(chat))) {
      by?.mids?.length && kept(chat, said(record.items, typed, context, refs, by), refusals.get(record.id) ?? `${labelOf(record.agent)} could not start.`);
      state(chat);
      return { error: `${labelOf(record.agent)} could not start.` };
    }
    if (peer?.turn.run.stopped) {
      state(chat);
      return { error: STOPPED_TEXT };
    }
    const { text, body } = await bodyOf(chat, { text: typed, context, images, files, peer, brief });
    const prompted = await framed(chat, body);
    const from = record.items.length;
    record.items = peer ? peerSaid(record.items, peer.from, peer.kind, text) : said(record.items, text, context, refs, by);
    keepName();
    record.title ||= titleFor(typed, by);
    record.updatedAt = deps.now();
    chat.turn = peer?.turn ?? freshTurn(chat);
    chat.quiet = peer !== undefined && record.id !== active;
    chat.busy = true;
    claims.delete(chat);
    workdirOf(chat) && deps.runs?.began(record.id);
    refs.forEach((ref, i) => post({ kind: ToView.AiImageData, ...ref, ...(authorOf(chat) && { chat: chat.record.id }), data: images[i]!.data }));
    if (record.id === active && (resumedFresh || from === 0 || refs.length || peer || by || fromQueue)) {
      snapshot(chat);
    }
    state(chat);
    persist();
    heard?.();
    await deps.images.trim(referenced());
    const session = chat.live;
    if (!session) {
      idle(chat);
      return { error: `${labelOf(record.agent)} was closed.` };
    }
    chat.watch = workdirOf(chat) ? null : turnWatch(rootOf(chat));
    await chat.watch?.begin();
    await sendWatched(chat, session, prompted, images);
    if (moving.has(chat)) {
      return movedOut(chat, body, images, from);
    }
    await chat.settling;

    const turn = record.items.slice(from);
    if (!chat.turn?.run.stopped && hitContextLimit(turn)) {
      return compactRetry(chat, body, images, from);
    }

    const fallback = peer || record.pinned ? null : modelFallback(record.configs, answerOf(turn), tried);
    if (!fallback) {
      await runEnded(chat);

      return outcomeOf(chat, turn);
    }
    const rejected = record.configs.find((config) => config.id === fallback.id)?.current ?? '';
    await setConfig(fallback.id, fallback.value, record.id);

    return turnIn(chat, { text, context, images, peer, brief, check }, [...tried, rejected, fallback.value]);
  }

  const untilIdle = async (chat: Chat): Promise<void> => {
    while (chat.busy || chat.opening) {
      await new Promise<void>((wake) => chat.waiters.push(wake));
    }
  };

  const converse = (chat: Chat, peer: Peer, text: string): Promise<Outcome> => {
    const job = async (): Promise<Outcome> => {
      await untilIdle(chat);
      if (peer.turn.run.stopped) {
        return { error: STOPPED_TEXT };
      }
      try {
        return await sendIn(chat, { text, context: null, images: [], peer });
      } catch (error) {
        return { error: messageOf(error) };
      }
    };
    const next = chat.line.then(job);
    chat.line = next;

    return next;
  };

  const waiting = new Map<string, string>();
  const pending = new Map<string, Promise<Outcome>>();

  const reaches = (from: string, to: string): boolean => {
    const seen = new Set<string>();
    for (let at: string | undefined = from; at && !seen.has(at); at = waiting.get(at)) {
      if (at === to) {
        return true;
      }
      seen.add(at);
    }

    return false;
  };

  const latestOf = (slug: string, author: string | undefined = deps.keeper): Chat | undefined => [...chats.values()].filter((c) => c.record.slug === slug && (author === undefined || authorOf(c) === author)).sort((a, b) => b.record.updatedAt - a.record.updatedAt)[0];

  async function hired(def: AgentDef, agents: AgentDef[], author?: string): Promise<Chat | string> {
    const chat = created(def.provider as AcpId, { slug: def.slug, prompt: rolePrompt(def, agents, deps.showing?.() === true), team: teamRoster(agents, def.slug) }, undefined, author);
    if (!(await connect(chat))) {
      chats.delete(chat.record.id);
      switcher.forget(chat.record.id);
      return `${def.name} could not start. Check that ${def.provider} is installed and signed in.`;
    }
    persist();
    deps.created(chats.size, live().length);
    state(chat);

    return chat;
  }

  function quiet(def: AgentDef, agents: AgentDef[], author?: string): Chat {
    const chat = created(def.provider as AcpId, { slug: def.slug, prompt: rolePrompt(def, agents, deps.showing?.() === true), team: teamRoster(agents, def.slug) }, undefined, author);
    chat.opening = false;

    return chat;
  }

  const refused = (error: string): Sent => ({ ok: false, error });

  const callable = (agents: AgentDef[]): AgentDef[] => agents.filter((each) => allows(each, Reach.Callable));

  async function message(ask: { from: string; to: string; text: string; reply: ReplyTo }): Promise<Sent> {
    load();
    const sender = chats.get(ask.from);
    if (!sender) {
      return refused(NOT_IN_CHAT);
    }
    const address = readAddress(ask.to);
    if (address) {
      return group ? group.send(sender.record.id, (sender.turn ??= freshTurn(sender)), address, ask.text) : refused(NO_GROUPS);
    }
    const agents = await deps.agents();
    const def = agents.find((each) => each.slug === ask.to);
    if (!def) {
      return refused(`No agent ${ask.to}. Your team: ${callable(agents).map((each) => each.slug).join(', ')}.`);
    }
    const unavailable = refusalOf(def, Reach.Callable);
    if (unavailable) {
      return refused(unavailable);
    }
    const turn = (sender.turn ??= freshTurn(sender));
    const home = latestOf(ask.to, authorOf(sender));
    const check = { chain: turn.chain, to: ask.to, run: turn.run, blocked: ask.reply === ReplyTo.Poll && home !== undefined && reaches(home.record.id, sender.record.id) };
    if (!vet(check)) {
      await group?.pay(turn.run);
    }
    const refusal = vet(check);
    if (refusal) {
      return refused(refusalText(refusal, check));
    }
    turn.run.messages++;
    const target = home ?? (await hired(def, agents, authorOf(sender)));
    if (typeof target === 'string') {
      return refused(target);
    }
    const you: PeerFrom = { slug: sender.record.slug ?? sender.record.id, name: agents.find((each) => each.slug === sender.record.slug)?.name ?? labelOf(sender.record.agent), provider: sender.record.agent, face: sender.record.face ?? lookForChat(sender.record.id) };
    const them: PeerFrom = { slug: def.slug, name: def.name, provider: def.provider, face: target.record.face ?? lookForChat(target.record.id) };
    const outcome = converse(target, { from: you, kind: PeerKind.Message, turn: { run: turn.run, chain: [...turn.chain, ask.to], chats: [...turn.chats, target.record.id] } }, ask.text);
    const handle = deps.newId();
    if (ask.reply === ReplyTo.Poll) {
      waiting.set(sender.record.id, target.record.id);
      pending.set(handle, outcome.finally(() => void waiting.delete(sender.record.id)));
    } else {
      void outcome.then((done) => converse(sender, { from: them, kind: PeerKind.Reply, turn }, 'reply' in done ? done.reply : `could not answer: ${done.error}`));
    }

    return { ok: true, handle };
  }

  const ownedHere = (author: string | null | undefined): boolean => ownsChat(author, deps.keeper, deps.keeper);

  async function card(id: string): Promise<GroupCard | null> {
    load();
    const project = deps.group?.project();
    const key = project && dirKey(project);
    const record = chats.get(id)?.record ?? (await diskRow(id));
    if (!project || !key || !record || !ownedHere(record.author) || ('parent' in record && record.parent)) {
      return null;
    }
    const rows = Object.values((await deps.archive?.index?.().catch(() => ({}) as Record<string, StoredChat>)) ?? {});
    const loadedChats = [...chats.values()].filter((chat) => !chat.record.parent).map((chat) => chat.record);
    const seats = [...new Map([...rows, ...loadedChats].map((seat) => [seat.id, seat])).values()];
    const identity = identifyRows(seats).get(id);

    return { chat: id, project: key, projectName: basename(project), name: shownName(seats, id) || labelOf(record.agent as AcpId), face: identity?.face ?? record.face ?? lookForChat(id), provider: record.agent };
  }

  async function held(id: string): Promise<Chat | null> {
    const found = chats.get(id);
    if (found) {
      return found;
    }
    const chat = await diskChat(id, deps.keeper);
    if (!chat) {
      return null;
    }
    chats.set(id, chat);
    await trimLive(id);
    persist();

    return chat;
  }

  const keptReply = (outcome: Promise<GroupReply>): string => {
    const handle = deps.newId();
    pending.set(handle, outcome);

    return handle;
  };

  const ofRun = (run: Run): Chat[] => [...chats.values()].filter((chat) => chat.turn?.run === run && chat.busy);

  const group =
    deps.group &&
    groupMessages({
      link: deps.group.link,
      card,
      newId: () => randomUUID(),
      hear: async (id, from, kind, turn, text) => {
        const chat = await held(id);

        return chat ? converse(chat, { from, kind, turn }, text) : { error: NOT_IN_CHAT };
      },
      keep: keptReply,
      cancel: async (run) => {
        await Promise.all(ofRun(run).map((chat) => chat.live?.cancel()));
      }
    });

  async function task(slug: string, text: string, connect: ConnectAction[] = [], card?: TaskCard, author?: string): Promise<Started> {
    load();
    const agents = await deps.agents();
    const def = agents.find((each) => each.slug === slug);
    if (!def) {
      return refused(`No agent ${slug}. Your team: ${callable(agents).map((each) => each.slug).join(', ')}.`);
    }
    const unavailable = refusalOf(def, Reach.StartsAlone);
    if (unavailable) {
      return refused(unavailable);
    }
    const chat = latestOf(slug, author) ?? (await hired(def, agents, author));
    if (typeof chat === 'string') {
      return refused(chat);
    }
    void sendIn(chat, { text, context: null, images: [], by: { origin: MessageOrigin.Feega, ...(card && { task: card }), ...(connect.length > 0 && { connect }) } });

    return { ok: true };
  }

  async function setup(slug: string, text: string, author?: string): Promise<Outcome> {
    load();
    const agents = await deps.agents();
    const def = agents.find((each) => each.slug === slug);
    if (!def) {
      return { error: `No agent ${slug}.` };
    }
    const chat = latestOf(slug, author) ?? quiet(def, agents, author);
    const refusal = setupRefusal(chat.record.agent, labelOf(chat.record.agent));
    if (refusal) {
      return { error: refusal };
    }
    await untilIdle(chat);
    await halt(chat);
    chat.confined = true;
    chat.draining = true;
    try {
      const outcome = await turnIn(chat, { text, context: null, images: [], by: { origin: MessageOrigin.Feega, setup: true } }).finally(async () => {
        chat.confined = false;
        await halt(chat);
        state(chat);
      });
      await drain(chat);

      return outcome;
    } finally {
      chat.draining = false;
    }
  }

  async function endRun(slug: string, author?: string) {
    load();
    const chat = latestOf(slug, author);
    chat && (await halt(chat));
  }

  const delegatedBy = (id: string): number => [...delegating].filter((child) => chats.get(child)?.record.parent === id).length;

  async function isolate(chat: Chat, task: string) {
    if (chat.record.isolation !== Isolation.Worktree || workdirOf(chat) || chat.live) {
      return;
    }

    const run = await deps.runs?.begin(chat.record.agent, task);
    run && deps.runs?.attach(run.id, chat.record.id);
  }

  const helperNear = ({ record: one }: Chat, { record: other }: Chat): boolean => one.parent === other.id || other.parent === one.id || (one.parent != null && one.parent === other.parent);

  const sharesWith = (chat: Chat, other: Chat): boolean => other !== chat && other.busy && !workdirOf(other) && rootOf(other) === rootOf(chat) && !helperNear(chat, other) && !other.checking;

  const movable = (chat: Chat): boolean => Boolean(deps.runs) && exits.has(chat) && !workdirOf(chat) && !chat.record.cwd && !chat.checking && delegatedBy(chat.record.id) === 0;

  function claimed(chat: Chat): boolean {
    if (moving.has(chat)) {
      return false;
    }
    if (claims.has(chat) || !movable(chat) || ![...claims].some((other) => sharesWith(chat, other))) {
      claims.add(chat);
      return true;
    }
    exits.get(chat)!();

    return false;
  }

  const busyWriter = async (chat: Chat): Promise<boolean> => {
    const folder = deps.root();
    for (const other of chats.values()) {
      if (other === chat || !other.busy || workdirOf(other) || rootOf(other) !== folder || helperNear(chat, other) || other.checking) {
        continue;
      }
      if (await other.watch?.touched()) {
        return true;
      }
    }

    return false;
  };

  async function copyIfNeeded(chat: Chat, task: string, check?: CheckAsk): Promise<boolean> {
    if (!deps.runs || workdirOf(chat) || chat.record.cwd || check) {
      return false;
    }
    try {
      return (await busyWriter(chat)) && (await ownCopy(chat, task));
    } catch {
      return false;
    }
  }

  async function ownCopy(chat: Chat, task: string): Promise<boolean> {
    const run = await deps.runs?.begin(chat.record.agent, task);
    if (!run) {
      return false;
    }
    deps.runs?.attach(run.id, chat.record.id);
    if (!workdirOf(chat)) {
      return false;
    }
    noteIn(chat, SHARED_COPY_NOTE);

    return true;
  }

  const copiedForTurn = async (chat: Chat, task: string, check?: CheckAsk): Promise<boolean> => {
    const running = copying.get(chat.record.id);
    if (running) {
      return running;
    }
    const work = copyIfNeeded(chat, task, check).finally(() => copying.delete(chat.record.id));
    copying.set(chat.record.id, work);

    return work;
  };

  async function launchedAsAsked(child: Chat): Promise<string | null> {
    if (!child.record.pinned) {
      return null;
    }
    await warm(child);

    return child.live ? unmet(child.record.pinned, child.record.configs) : `${labelOf(child.record.agent)} ${NOT_SIGNED_IN}`;
  }

  async function delegateRun(child: Chat, { task, isolation }: Delegation): Promise<Outcome> {
    try {
      isolation === Isolation.Worktree && (child.record.isolation = isolation);
      await isolate(child, task);
    } finally {
      child.opening = false;
      child.waiters.splice(0).forEach((wake) => wake());
    }
    const refused = await launchedAsAsked(child);
    if (refused) {
      return { error: refused };
    }

    return sendIn(child, { text: task, context: null, images: [], by: { origin: MessageOrigin.Feega }, brief: DELEGATE_BRIEF });
  }

  const followUp = (child: Chat, { task }: Delegation): Promise<Outcome> => sendIn(child, { text: task, context: null, images: [], by: { origin: MessageOrigin.Feega }, brief: DELEGATE_BRIEF });

  async function handBack(parent: Chat, child: Chat, ask: Delegation, run: (child: Chat, ask: Delegation) => Promise<Outcome> = delegateRun) {
    const ran = await run(child, ask).catch((error): Outcome => ({ error: messageOf(error) }));
    const outcome: Outcome = 'error' in ran && child.record.pinned ? { error: `${labelOf(child.record.agent)} stopped and no other provider was tried: ${ran.error}` } : ran;
    delegating.delete(child.record.id);
    delete child.record.delegated;
    persist();
    postChats();
    if (stoppedOnPurpose.delete(child.record.id)) {
      return;
    }
    if (chats.get(parent.record.id) !== parent) {
      return;
    }
    const launched = launchedOf(child.record);
    const from: PeerFrom = { slug: child.record.id, name: child.record.title, provider: child.record.agent, chat: child.record.id, launched: [launched.model, launched.effort].filter(Boolean).join(', ') || undefined, face: child.record.face ?? lookForChat(child.record.id) };
    await converse(parent, { from, kind: PeerKind.Reply, turn: freshTurn(parent) }, resultText(outcome, ask.isolation));
  }

  const lastReply = (child: Chat): string => (child.record.items.findLast((item) => item.kind === ItemKind.Agent) as { text: string } | undefined)?.text ?? '';

  async function helper({ from, helper: id, verb, task, page = 1 }: HelperAction): Promise<HelperDone> {
    load();
    const parent = chats.get(from);
    const child = chats.get(id);
    if (!parent || !child || child.record.parent !== parent.record.id) {
      return { ok: false, error: NOT_YOURS };
    }
    if (verb === HelperVerb.Result) {
      const found = pageOf(lastReply(child), page);

      return found ? { ok: true, chat: id, ...found } : { ok: false, error: 'There is no such page of the result.' };
    }
    if (verb === HelperVerb.Stop) {
      delegating.has(id) && stoppedOnPurpose.add(id);
      await child.live?.cancel();
      await endAgent(child);

      return { ok: true, chat: id, state: 'stopped' };
    }
    if (!task?.trim()) {
      return { ok: false, error: 'Continuing a helper needs a task.' };
    }
    if (child.busy || delegating.has(id)) {
      return { ok: false, error: 'That helper is still working.' };
    }
    if (!room()) {
      return { ok: false, error: `${MAX_LIVE} chats are already working. Stop one or wait for it to finish.` };
    }
    const agent = viewAgents().find((each) => each.id === child.record.agent);
    if (!agent) {
      return { ok: false, error: `${labelOf(child.record.agent)} is not available here.` };
    }
    if (child.record.agent !== parent.record.agent && !helperAllowed(agent.billing ?? Billing.Checking, deps.helpers?.get()[agent.id])) {
      return { ok: false, error: `${agent.label} is off for helpers because it is billed by use. The user turns it on in agent settings.` };
    }
    child.confined = parent.confined;
    parent.confined ? (child.record.confined = true) : delete child.record.confined;
    delegating.add(id);
    child.record.delegated = true;
    persist();
    postChats();
    void handBack(parent, child, { from, task, isolation: child.record.isolation ?? Isolation.Project }, followUp);

    return { ok: true, chat: id, state: 'continued' };
  }

  const latestKnown = (agent: AcpId): ChatRecord | undefined =>
    [...chats.values()]
      .map((each) => each.record)
      .filter((record) => record.agent === agent && record.configs.length)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];

  const configsKnown = (agent: AcpId): ConfigView[] | undefined => latestKnown(agent)?.configs;

  const lacksAdapter = (id: AcpId): boolean => adapterOf(id) !== null && !deps.adapters.ready(id);

  async function probeRun(id: string): Promise<ProbeOutcome> {
    if (!probes.hasReady(id)) {
      const known = configsKnown(id as AcpId);
      if (known) {
        return { configs: known };
      }
    }
    if (opensPageOnStart(id as AcpId) || lacksAdapter(id as AcpId)) {
      return { skipped: true };
    }
    if (userLive().length >= MAX_LIVE - 1) {
      return { busy: true };
    }
    const probe = created(id as AcpId, null);
    probe.opening = false;
    probe.draft = true;
    const stop = new AbortController();
    const giveUp = setTimeout(() => stop.abort(), ABANDON_MS - GIVE_UP_EARLY_MS);
    const onExit = () => stop.abort();
    process.once('exit', onExit);
    probing.set(probe.record.id, { reason: '', stop });
    try {
      await warm(probe);
      if (probe.live) {
        return { configs: probe.record.configs };
      }
      const reason = probing.get(probe.record.id)?.reason || NOT_SIGNED_IN;

      return agentErrorClass(reason) === AgentErrorClass.NotLoggedIn ? { signedOut: true } : { error: reason };
    } finally {
      clearTimeout(giveUp);
      process.off('exit', onExit);
      await halt(probe);
      probing.delete(probe.record.id);
      chats.delete(probe.record.id);
      persist();
      postChats();
    }
  }

  const cliVersion = (id: string): string | undefined => {
    if (deps.cliVersion) {
      return deps.cliVersion(id);
    }
    const agent = id as AcpId;
    const runtime = deps.adapters.runtime?.(agent) ?? ({ kind: 'private' } as const);
    if (runtime.kind === 'own') {
      return `${runtime.path}@${runtime.version}`;
    }
    const adapter = adapterOf(agent);
    if (adapter) {
      return `${adapter.pkg}@${adapter.version}@${runtime.kind}`;
    }
    const launch = launchOf(agent);
    if (!launch) {
      return undefined;
    }
    const env = deps.env();
    const found = env.path.map((dir) => join(dir, launch.command)).find((path) => env.exists(path));
    if (!found) {
      return `${launch.command} ${launch.args.join(' ')}`;
    }
    try {
      const stat = statSync(found);

      return `${found}@${stat.mtimeMs}:${stat.size}`;
    } catch {
      return found;
    }
  };

  const probes = providerProbes({ run: probeRun, store: { load: () => deps.models?.load() ?? { ready: {}, failed: {} }, save: (saved) => deps.models?.save(saved) }, now: deps.now, oneMs: ONE_MS, abandonMs: ABANDON_MS, parallel: PROBES_AT_ONCE, version: cliVersion });

  const ownLaunch = (agent: AcpAgent): Launch | null => {
    if (!agent.adapter) {
      return launchOf(agent.id);
    }

    return deps.adapters.ready(agent.id) ? deps.adapters.launch(agent.id) : null;
  };

  const launchEnv = (agent: AcpAgent): NodeJS.ProcessEnv => ({ ...childEnvOf(process.env), ...ownLaunch(agent)?.env });

  const billings = new Map<AcpId, { billing: Billing; at: number }>();

  const billingNow = (agent: AcpAgent): Billing => (billingOf(agent.id, launchEnv(agent)) === Billing.ByUse ? Billing.ByUse : (billings.get(agent.id)?.billing ?? Billing.Checking));

  async function billingFor(agent: AcpAgent): Promise<Billing> {
    const known = billings.get(agent.id);
    if (known && deps.now() - known.at < BILLING_TTL_MS) {
      return known.billing;
    }
    const byUse = billingOf(agent.id, launchEnv(agent)) === Billing.ByUse || (deps.loginStatus ? await loginByUse(agent.id, deps.loginStatus) : false);
    const billing = byUse ? Billing.ByUse : Billing.Subscription;
    billings.set(agent.id, { billing, at: deps.now() });

    return billing;
  }

  async function baseOffer(agent: AcpAgent): Promise<Offer> {
    const billing = await billingFor(agent);

    return { provider: agent.id as string, label: agent.label, billing, allowed: helperAllowed(billing, deps.helpers?.get()[agent.id]), modelConfig: null, effortConfig: null, models: [], efforts: [] };
  }

  const checkedAgo = (ageMs?: number): string | undefined => (ageMs !== undefined && ageMs >= PROBE_FRESH_MS ? `checked ${Math.round(ageMs / 60000)} minutes ago` : undefined);

  const withEntry = (base: Offer, entry: ProbeEntry): Offer => {
    if (entry.state === ProbeState.SignedOut) {
      return { ...base, unavailable: 'not signed in. Sign in to it in a terminal, then ask again' };
    }
    if (entry.state === ProbeState.Failed) {
      return { ...base, unknown: entry.note ?? 'its check failed', checked: checkedAgo(entry.ageMs) };
    }
    if (entry.state === ProbeState.Starting) {
      return { ...base, unknown: lacksAdapter(base.provider as AcpId) ? NOT_USED_YET : 'still starting, ask again' };
    }
    const model = entry.configs.find((config) => config.category === ConfigCategory.Model);
    const effort = entry.configs.find((config) => config.category === ConfigCategory.Effort);

    return { ...base, checked: checkedAgo(entry.ageMs), modelConfig: model?.id ?? null, effortConfig: effort?.id ?? null, models: model?.values ?? [], efforts: effort?.values ?? [] };
  };

  const probeable = (base: Offer): boolean => !opensPageOnStart(base.provider as AcpId) || configsKnown(base.provider as AcpId) !== undefined || probes.known(base.provider);

  const unprobed = (base: Offer): Offer => (probeable(base) ? base : { ...base, unknown: NOT_USED_YET });

  const worthProbing = (base: Offer, parent: AcpId, wanted?: string): boolean => probeable(base) && (wanted ? isOffer(base, wanted) : base.allowed || base.provider === parent);

  const probable = (): AcpAgent[] => acpAgents(deps.env()).filter((agent) => agent.installed);

  const offerNow = (agent: AcpAgent): Offer => {
    void billingFor(agent);
    const billing = billingNow(agent);

    return { provider: agent.id as string, label: agent.label, billing, allowed: helperAllowed(billing, deps.helpers?.get()[agent.id]), modelConfig: null, effortConfig: null, models: [], efforts: [] };
  };

  const seedKnown = () => {
    probable().forEach((agent) => {
      const known = latestKnown(agent.id);
      known && probes.seedOld(agent.id, known.configs, known.updatedAt);
    });
  };

  async function offers(parent: AcpId, wanted?: string, wait = false): Promise<Offer[]> {
    load();
    seedKnown();
    const bases = wait ? await Promise.all(probable().map(baseOffer)) : probable().map(offerNow);
    const ids = bases.filter((base) => worthProbing(base, parent, wanted)).map((base) => base.provider);
    const found = wait ? Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await probes.one(id)] as const))) : await probes.list(ids);

    return bases.map((base) => (found[base.provider] ? withEntry(base, found[base.provider]) : unprobed(base)));
  }

  const probeIds = (): string[] => {
    seedKnown();

    return probable().map(offerNow).filter((base) => base.allowed && probeable(base)).map((base) => base.provider);
  };

  let warming = false;

  const warmUp = (why: ProbeWhy = ProbeWhy.Background) => {
    if (warming && why === ProbeWhy.Background) {
      return;
    }
    warming = true;
    if (why !== ProbeWhy.Background) {
      void probes.warm(probeIds(), why);

      return;
    }
    setTimeout(() => void probes.warm(probeIds(), why), WARM_DELAY_MS).unref();
  };

  async function choices(from: string): Promise<Choices> {
    load();
    const asker = chats.get(from);

    if (!asker) {
      return { ok: false, error: NOT_IN_CHAT };
    }
    const past = turns.all();
    const found = await offers(asker.record.agent);

    return { ok: true, providers: found.map((offer) => ({ ...offer, history: turnHistory(past, offer.provider) })) };
  }

  async function delegate(ask: Delegation): Promise<Delegated> {
    load();
    const parent = chats.get(ask.from);
    if (!parent) {
      return { ok: false, error: NOT_IN_CHAT };
    }
    if (parent.record.parent) {
      return { ok: false, error: NO_NESTING };
    }
    const owner = parent.record.slug ? (await deps.agents()).find((each) => each.slug === parent.record.slug) : undefined;
    const unavailable = owner && refusalOf(owner, Reach.StartsAlone);
    if (unavailable) {
      return { ok: false, error: unavailable };
    }
    if (delegatedBy(parent.record.id) >= MAX_DELEGATED) {
      return { ok: false, error: `${MAX_DELEGATED} delegated runs are already working. Wait for one to finish.` };
    }
    const asked = Boolean(ask.provider || ask.model || ask.effort);
    const picked = asked ? pickHelper(ask, parent.record.agent, await offers(parent.record.agent, ask.provider ?? parent.record.agent, Boolean(ask.model || ask.effort))) : pickHelper(ask, parent.record.agent, []);
    if (!picked.ok) {
      return picked;
    }
    const child = created(picked.provider as AcpId, null, undefined, authorOf(parent));
    Object.assign(child.record.chosen, picked.provider === parent.record.agent && picked.explicit ? parent.record.chosen : {}, picked.chosen);
    picked.explicit && (child.record.pinned = picked.chosen);
    child.record.parent = parent.record.id;
    child.record.delegated = true;
    parent.record.compact && (child.record.compact = parent.record.compact);
    child.confined = parent.confined;
    parent.confined && (child.record.confined = true);
    child.record.title = titleOf(ask.title ?? ask.task.split('\n')[0]);
    delegating.add(child.record.id);
    persist();
    postChats();
    void handBack(parent, child, ask);

    return { ok: true, chat: child.record.id };
  }

  function refreshed(chat: Chat) {
    chat.draft = false;
    chat.record.updatedAt = deps.now();
    persist();
    if (chat.record.id === active) {
      snapshot(chat);
    }
    postChats();
  }

  async function announceIn(slug: string, text: string, author?: string): Promise<Chat | null> {
    load();
    const agents = await deps.agents();
    const def = agents.find((each) => each.slug === slug);
    if (!def) {
      return null;
    }
    const chat = latestOf(slug, author) ?? quiet(def, agents, author);
    if (chat.busy) {
      return null;
    }
    chat.record.items = [...chat.record.items, { kind: ItemKind.Agent, text }];
    refreshed(chat);

    return chat;
  }

  async function announce(slug: string, text: string, author?: string): Promise<boolean> {
    return (await announceIn(slug, text, author)) !== null;
  }

  async function offerIn(slug: string, text: string, author?: string): Promise<Chat | null> {
    load();
    const chat = latestOf(slug, author);

    return chat && awaitsAnswer(chat.record.items) ? null : announceIn(slug, text, author);
  }

  async function offer(slug: string, text: string, author?: string): Promise<boolean> {
    return (await offerIn(slug, text, author)) !== null;
  }

  function lastSaid(slug: string, id?: string, author?: string): string | null {
    load();
    const found = id ? chats.get(id) : latestOf(slug, author);
    if (author !== undefined && found && authorOf(found) !== author) {
      return null;
    }

    return lastAgentText(found?.record.items ?? []);
  }

  function exchange(id: string | undefined, typed: string, reply: string, by?: Sender, author?: string) {
    const chat = ownChat(id, author);
    if (!chat) {
      return;
    }
    chat.record.items = [...said(chat.record.items, typed, null, [], by), { kind: ItemKind.Agent, text: reply }];
    keepName();
    chat.record.title ||= titleOf(typed);
    refreshed(chat);
  }

  async function reply(handle: string, waitMs: number): Promise<Answer> {
    const outcome = pending.get(handle);
    if (!outcome) {
      return { error: NO_SUCH_MESSAGE };
    }
    const settled = await Promise.race([outcome, new Promise<null>((resolve) => setTimeout(resolve, waitMs, null))]);
    if (!settled) {
      return { pending: true };
    }
    pending.delete(handle);

    return settled;
  }

  async function cancel(id?: string, author?: string) {
    const chat = ownChat(id, author);
    if (!chat) {
      return;
    }
    if (pauseOf(chat.record.items)) {
      setPause(chat, null);
    }
    const run = chat?.turn?.run;
    const own = run ? [...chats.values()].filter((c) => c.turn?.run === run && (c.busy || c === chat)) : chat ? [chat] : [];
    const helpers = chat ? workingBelow(chat.record.id) : [];
    helpers.filter((each) => delegating.has(each.record.id)).forEach((each) => stoppedOnPurpose.add(each.record.id));
    const chain = [...new Set([...own, ...helpers])];
    helpers.length && chat && noteIn(chat, stoppedHelpers(helpers.length));
    if (run && !run.stopped) {
      run.stopped = true;
      group?.halt(run);
    }
    await Promise.all(chain.map((c) => c.live?.cancel()));
    await Promise.all(chain.filter((c) => c.record.parent).map(endAgent));
  }

  const stoppedOnPurpose = new Set<string>();

  const workingBelow = (id: string): Chat[] => descendantsOf([...chats.values()].map((c) => ({ id: c.record.id, parent: c.record.parent, chat: c })), id).map((each) => each.chat).filter((c) => c.busy || delegating.has(c.record.id));

  async function endAgent(chat: Chat) {
    await Promise.race([untilIdle(chat), new Promise((wake) => setTimeout(wake, STOP_GRACE_MS))]);
    await halt(chat);
    idle(chat);
    await deps.runs?.stopped?.(chat.record.id);
  }

  function moveToFeega({ record }: Chat): void {
    const earlier = acpAgents(deps.env()).find((agent) => agent.id === record.agent)?.label;
    Object.assign(record, { agent: AcpId.Feega, sessionId: null, forkOf: null, mode: null, modes: [], configs: [], usage: null, chosen: {}, updatedAt: deps.now(), ...(record.items.length && { handoff: earlier }) });
  }

  async function nameOf(chat: string): Promise<string | null> {
    load();
    const record = chats.get(chat)?.record;
    if (!record) {
      return null;
    }

    return (await deps.agents()).find((each) => each.slug === record.slug)?.name ?? labelOf(record.agent);
  }

  const groupOf = async (chat: string) => (await group?.roster(chat)) ?? [];

  const team = async (): Promise<Teammate[]> => callable(await deps.agents()).map(({ slug, name, role, provider }) => ({ slug, name, role, provider }));

  async function sendAgain(chat: Chat, asked: NonNullable<ReturnType<typeof cutOffAsk>>) {
    chat.draining = true;
    const pictures = await Promise.all((asked.images ?? []).map(deps.images.read));
    const { kind: _kind, text, context, images: _images, imported: _imported, ...by } = asked;
    await sendIn(chat, { text, context, images: pictures.filter((picture) => picture !== null), by: by.origin && { ...by, origin: by.origin }, fromQueue: true });
  }

  async function retry(id?: string, author?: string) {
    const chat = ownChat(id, author);
    chat && !chat.busy && judged(chat, TurnVerdict.Retried);
    if (chat && pauseOf(chat.record.items)) {
      await resumeLimited(chat);
      return;
    }
    const asked = chat && cutOffAsk(chat.record.items);
    if (asked) {
      chat.busy || chat.draining || chat.opening || (await sendAgain(chat, asked));
      return;
    }
    if (!chat || chat.live || chat.opening) {
      return;
    }
    if (chat.record.items.at(-1)?.kind === ItemKind.Error) {
      chat.record.items = chat.record.items.slice(0, -1);
      snapshot(chat);
    }
    if (await connect(chat)) {
      persist();
    }
    state(chat);
  }

  let rechecking: NodeJS.Timeout | undefined;

  async function prepare() {
    const rows: AdapterRow[] = acpAgents(deps.env())
      .filter((a) => a.installed && a.adapter && !usesGateway(a.id))
      .map(({ id, label }) => ({ agent: id, label, state: deps.adapters.ready(id) ? AdapterState.Ready : AdapterState.Installing }));
    const announce = () => post({ kind: ToView.Adapters, rows: rows.map((r) => ({ ...r })) });
    announce();
    for (const row of rows.filter((r) => r.state === AdapterState.Installing)) {
      try {
        await deps.adapters.install(row.agent);
        row.state = AdapterState.Ready;
      } catch (error) {
        row.state = AdapterState.Failed;
        row.reason = messageOf(error);
      }
      announce();
    }
    const refresh = () => rows.filter((r) => r.state === AdapterState.Ready).forEach((r) => void deps.adapters.update?.(r.agent));
    refresh();
    clearInterval(rechecking);
    rechecking = setInterval(refresh, RECHECK_MS).unref();
  }

  function announceCredits() {
    void credits().then((found) => post({ kind: ToView.AiCredits, credits: found }));
  }

  const nextModelOf = (agent: AcpId): string | undefined => {
    const model = configsKnown(agent)?.find((config) => config.category === ConfigCategory.Model);
    const current = model && (lastChosen(agent)[model.id] ?? model.current);

    return model?.values.find((value) => value.id === current)?.name;
  };

  const viewAgents = (): AcpAgent[] =>
    acpAgents(deps.env()).map((agent) => ({ ...agent, model: nextModelOf(agent.id), compacts: hasCompaction(agent.id), failing: startFailed.has(agent.id), billing: billingNow(agent), helpers: helperAllowed(billingNow(agent), deps.helpers?.get()[agent.id]) }));

  function announceProviders() {
    const shown = viewAgents();
    post({ kind: ToView.AiAgents, agents: shown, compact: deps.compact?.get() });
    void credits().then((found) => {
      const now = viewAgents();
      if (JSON.stringify(now) !== JSON.stringify(shown)) {
        post({ kind: ToView.AiAgents, agents: now, compact: deps.compact?.get() });
      }
      post({ kind: ToView.AiCredits, credits: found });
    });
  }

  async function open(id: string, request?: string, have?: Have, author?: string) {
    load();
    const found = chats.get(id);
    const archive = deps.archive;
    const chat = found ? (owned(found, author) ? found : undefined) : archive?.index && archive.read ? await diskChat(id, author) : undefined;
    if (!chat) {
      request && snapshot(undefined, request);
      return;
    }
    if (!found) {
      chats.set(chat.record.id, chat);
      await trimLive(chat.record.id);
      persist();
    }
    active = keepsActive(request) ? active : id;
    snapshot(chat, request, have);
    postChats();
  }

  async function switchMaker(chat: Chat, value: string): Promise<string | null> {
    const { record } = chat;
    if (chat.busy || chat.opening) {
      return SWITCH_WHEN_DONE;
    }
    const earlier = labelOfValue(pickOf(record)[MODEL_CONFIG] ?? '');
    await halt(chat);
    Object.assign(record, { sessionId: null, mode: null, modes: [], configs: [], usage: null, chosen: { ...record.chosen, [MODEL_CONFIG]: value }, updatedAt: deps.now() });
    if (record.items.length) {
      record.handoff = earlier;
      record.items = [...record.items, { kind: ItemKind.Note, text: SWITCHED(labelOfValue(value)) }];
    }
    snapshot(chat);
    await connect(chat);
    persist();
    snapshot(chat);
    state(chat);
    deps.configured(ConfigCategory.Model, value);

    return null;
  }

  const sessionValueOf = (id: string, value: string): string => {
    const model = id === MODEL_CONFIG ? elsewhereOf({ [MODEL_CONFIG]: value }) : null;

    return model ? openCodeModelOf(model) : value;
  };

  const changesMaker = (chat: Chat, id: string, value: string): boolean =>
    id === MODEL_CONFIG && usesGateway(chat.record.agent) && Object.keys(soldEdits).length > 0 && makerOfValue(value) !== makerOfValue(pickOf(chat.record)[MODEL_CONFIG] ?? '');

  async function changeConfig(chat: Chat | undefined, id: string, value: string): Promise<string | null> {
    chat && (await warm(chat));
    const option = chat?.record.configs.find((o) => o.id === id);
    if (!chat?.live || !option) {
      return NOT_STARTED;
    }
    if (confines(chat) && id === MODEL_CONFIG && otherMakerOf({ [id]: value })) {
      return CLAUDE_ONLY;
    }
    if (changesMaker(chat, id, value)) {
      return switchMaker(chat, value);
    }
    try {
      await chat.live.setConfig(id, sessionValueOf(id, value));
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
    chat.record.chosen = { ...chat.record.chosen, [id]: value };
    chat.record.updatedAt = deps.now();
    persist();
    postChats();
    deps.configured(option.category, value);

    return null;
  }

  async function setConfig(id: string, value: string, chatId?: string, author?: string) {
    const chat = ownChat(chatId, author);
    chat && (await untilOpened(chat));
    if (!chat?.live || !chat.record.configs.some((o) => o.id === id)) {
      return;
    }
    const failure = await changeConfig(chat, id, value);
    failure !== null && failed(failure, chat.record.id);
  }

  async function pickConfig(id: string, value: string, chatId?: string, author?: string) {
    const chat = ownChat(chatId, author);
    const option = chat?.record.configs.find((each) => each.id === id);
    chat && option && option.current !== value && judged(chat, TurnVerdict.Switched);
    await setConfig(id, value, chatId, author);
  }

  async function upgradeModel(chatId?: string, author?: string) {
    const chat = ownChat(chatId, author);
    if (!chat) {
      return;
    }
    const ids = switcher.click(chat.record.id);
    await Promise.all(ids.flatMap((id) => (chats.get(id) ? [switchWhenIdle(chats.get(id)!)] : [])));
  }

  function keepName() {
    identify();
  }

  function setFace(id: string, look: FeegoLook, author?: string) {
    load();
    const chat = ownChat(id, author);
    if (!chat) {
      return;
    }
    chat.record.face = look;
    persist();
    postChats();
  }

  function rename(id: string, title: string, author?: string) {
    const chat = ownChat(id, author);
    if (!chat || !title.trim()) {
      return;
    }
    chat.record.title = title.trim();
    chat.record.named = true;
    persist();
    postChats();
  }

  async function archive(id: string, archived: boolean, author?: string) {
    load();
    const chat = chats.get(id);
    const row = chat ? null : await diskRow(id);
    if (chat) {
      if (!owned(chat, author)) {
        return;
      }
    } else if (row) {
      if (!ownsChat(row.author, author, deps.keeper)) {
        return;
      }
    } else {
      return;
    }
    if (chat) {
      if (archived) {
        chat.record.archived = true;
      } else {
        delete chat.record.archived;
      }
    }
    const meta = chat ? metaFor(chat.record) : row!;
    await deps.archive?.archive(meta, archived, chat?.record.items).catch(() => undefined);
    persist();
    postChats();
  }

  const imagesOf = (item: Item): ImageRef[] => (item.kind === ItemKind.User ? (item.images ?? []) : item.kind === ItemKind.Tool ? (item.tool.images ?? []) : []);

  const referenced = (): ImageRef[] => [...chats.values()].flatMap((c) => c.record.items.flatMap(imagesOf));

  const IMAGE_RETRY_MS = 400;

  async function lookup(ref: ImageRef, author?: string) {
    load();
    const holders = [...chats.values()].filter((chat) => author === undefined || authorOf(chat) === author);
    const found = holders.flatMap((chat) => chat.record.items.flatMap(imagesOf).filter((each) => each.hash === ref.hash).map((known) => ({ chat, known })))[0];
    await Promise.all(saving);
    const picture = found ? await deps.images.read(found.known) : null;

    return picture && found ? { ...found, picture } : null;
  }

  async function image(ref: ImageRef, author?: string) {
    const found = (await lookup(ref, author)) ?? (await new Promise((done) => setTimeout(done, IMAGE_RETRY_MS)), await lookup(ref, author));
    if (found) {
      post({ kind: ToView.AiImageData, ...found.known, ...(authorOf(found.chat) && { chat: found.chat.record.id }), data: found.picture.data });

      return;
    }
    post({ kind: ToView.AiImageMissing, hash: ref.hash, ...(author !== undefined && { for: author }) });
  }

  async function remove(id: string, author?: string) {
    const chat = ownChat(id, author);
    if (!chat || !(await deps.confirm(`Delete "${chat.record.title || 'this chat'}"?`, DELETE_ACTION))) {
      return;
    }
    await halt(chat);
    await dropTurns(chat);
    chats.delete(id);
    switcher.forget(id);
    persist();
    await deps.archive?.forget?.(id);
    await deps.images.release(referenced());
    await deps.removeAttachments?.(projectOf(chat), id);
    if (active === id) {
      active = null;
      snapshot(undefined);
    }
    postChats();
  }

  function permit(chatId: string, title: string): Promise<boolean> {
    load();
    const chat = chats.get(chatId);
    if (!chat) {
      return Promise.resolve(false);
    }
    const id = `${PERMIT_PREFIX}${deps.newId()}`;
    const tool = { id, title, kind: 'read', status: ToolStatus.Pending, diffs: [] };
    return new Promise<boolean>((resolve) => {
      permits.set(id, { chat: chatId, resolve });
      deliver(chat, { kind: AgentEventKind.Permission, id, tool, options: PERMIT_OPTIONS });
    });
  }

  function answer(id: string, optionId: string | null, chatId?: string, author?: string) {
    load();
    const pendingPermit = permits.get(id);
    const holding = [...chats.values()].find((each) => each.record.items.some((item) => item.kind === ItemKind.Permission && item.id === id))?.record.id;
    const wanted = chatId ?? pendingPermit?.chat ?? holding;
    const chat = wanted === undefined ? ownChat(undefined, author) : ownChat(wanted, author);
    if (!chat || (pendingPermit && pendingPermit.chat !== chat.record.id) || (holding !== undefined && holding !== chat.record.id)) {
      return;
    }
    const ask = chat.record.items.find((i) => i.kind === ItemKind.Permission && i.id === id);
    const name = ask?.kind === ItemKind.Permission ? (ask.options.find((o) => o.id === optionId)?.name ?? PERMIT_CANCELLED) : '';
    chat.record.items = answered(chat.record.items, id, name);
    if (pendingPermit) {
      permits.delete(id);
      pendingPermit.resolve(optionId === PERMIT_YES);
    } else {
      chat.live?.answer(id, optionId);
    }
    settled(chat.record.id, id);
    deps.alerts.clear(chat.record.id);
    postChats();
  }

  const finished = async (chat: Chat) => {
    await chat.settling;
    await runEnded(chat);
  };

  async function reattachLive(chat: Chat) {
    if (!(await connect(chat))) {
      return;
    }
    if (chat.live?.working) {
      chat.busy = true;
      chat.afterTurn = () => void finished(chat).then(() => drain(chat));
      state(chat);
      return;
    }
    await settleRun(chat);
  }

  async function settleRun(chat: Chat) {
    if (!chat.busy && deps.runs?.working?.(chat.record.id)) {
      await finished(chat);
    }
  }

  async function endCutOffTurn(chat: Chat) {
    await deps.detached?.stop(chat.record.id);
    noteCutOff(chat, FEEGA_CUT_OFF);
    chat.opening = false;
    chat.waiters.splice(0).forEach((wake) => wake());
    await settleRun(chat);
  }

  async function reattachFinished(chat: Chat) {
    try {
      deps.detached?.collect(chat.record.id, chat.record.logSeen ?? 0).forEach(({ event, n }) => heard(chat, event, n));
      await chat.settling;
      await settleRun(chat);
    } finally {
      chat.opening = false;
      chat.waiters.splice(0).forEach((wake) => wake());
    }
  }

  const inProject = (dir: string): boolean => {
    const path = relative(deps.root(), dir);

    return !path.startsWith('..') && !isAbsolute(path);
  };

  async function reattach() {
    load();
    const found = deps.detached?.survey() ?? { live: [], finished: [], interrupted: [] };
    const claimed = [...found.live, ...found.finished].flatMap((meta) => chats.get(meta.chat) ?? []);
    claimed.forEach((chat) => ((chat.opening = true), cutOff.delete(chat.record.id)));
    found.interrupted.forEach((meta) => cutOff.add(meta.chat));
    await deps.runs?.restored?.();
    for (const meta of found.live) {
      const chat = chats.get(meta.chat);
      if (chat && usesGateway(chat.record.agent)) {
        await endCutOffTurn(chat);
        continue;
      }

      if (chat) {
        await reattachLive(chat);
        continue;
      }

      inProject(meta.cwd) && (await deps.detached?.stop(meta.chat));
    }
    for (const meta of found.finished) {
      const chat = chats.get(meta.chat);
      chat ? await reattachFinished(chat) : deps.detached?.collect(meta.chat, 0);
    }
    for (const id of cutOff) {
      const chat = chats.get(id);
      chat && noteCutOff(chat, HOST_RESTARTED_NOTE);
    }
    for (const chat of chats.values()) {
      !chat.live && (await settleRun(chat));
    }
    persist();
    postChats();
  }

  return {
    refreshProviders: announceProviders,
    quotas,
    working: () => [...chats.values()].filter((chat) => chat.busy || delegating.has(chat.record.id) || starting.has(chat.record.id)).map(rootOf),
    rows: () => (load(), rows()),
    owns: (id: string, author?: string): boolean => (load(), owned(chats.get(id), author)),
    exists: async (id: string): Promise<boolean> => (load(), chats.has(id)) || Boolean(await diskRow(id)),
    present: async (id: string, author?: string): Promise<boolean> => {
      load();
      const found = chats.get(id);
      if (found) {
        return owned(found, author);
      }
      const row = await diskRow(id);
      if (!row) {
        return false;
      }

      return ownsChat(row.author, author, deps.keeper);
    },
    projectOf: (id: string) => {
      load();
      const chat = chats.get(id);

      return chat ? projectOf(chat) : deps.root();
    },
    activeChat: (): string | null => active,
    dropEmpty: (keep: string) => {
      const empty = [...chats.values()].filter((c) => c.record.id !== keep && c.record.items.length === 0 && !c.busy && !c.opening);
      empty.forEach((c) => (c.live?.close(), chats.delete(c.record.id)));
      if (empty.length > 0) {
        persist();
        postChats();
      }
    },
    list: (reason: AiListReason = AiListReason.Background) => {
      load();
      post({ kind: ToView.AiPolicy, policy: deps.policy.get() });
      announceProviders();
      deps.reviewSkills?.();
      warmUp(LIST_WHY[reason]);
      snapshot(current());
      postChats();
      postSubagents();
    },
    signedIn: () => probes.signedIn([AcpId.Feega]),
    wake: (id?: string, author?: string) => {
      const open = ownChat(id, author);
      if (open) {
        void warm(open);
      }
    },
    setPolicy: (policy: Policy) => {
      if (isPolicy(policy)) {
        deps.policy.set(policy);
        post({ kind: ToView.AiPolicy, policy });
      }
    },
    setCompact: (target: CompactTarget, setting: CompactSetting, author?: string) => {
      if (target.scope === 'chat') {
        const chat = ownChat(target.chat, author);
        chat && (chat.record.compact = setting);
        persist();
        return;
      }
      const now = deps.compact?.get() ?? NO_COMPACT;
      deps.compact?.set(target.scope === 'all' ? { ...now, all: setting } : { ...now, providers: { ...now.providers, [target.provider]: setting } });
      announceProviders();
    },
    setHelper: (provider: string, allowed: boolean) => {
      deps.helpers?.set(provider, allowed);
      announceProviders();
    },
    setConfig: pickConfig,
    upgradeModel,
    retry,
    prepare,
    setMode: async (id: string, chat?: string, author?: string) => {
      const found = ownChat(chat, author);
      found && (await warm(found));
      await found?.live?.setMode(id);
    },
    start,
    importChat,
    adopt,
    adoptPictures,
    switchAgent,
    send,
    editQueued,
    removeQueued,
    image,
    open,
    rename,
    archive,
    setFace,
    remove,
    cancel,
    halt: async (id: string) => {
      const chat = chats.get(id);
      if (!chat) {
        await deps.detached?.stop(id);
        return;
      }

      await halt(chat);
      idle(chat);
    },
    reattach,
    release: (id: string, author?: string) => {
      const chat = ownChat(id, author);
      if (chat?.live && !chat.busy) {
        chat.live.close();
        chat.live = null;
      }
    },
    message,
    delegate,
    helper,
    choices,
    nameOf,
    task,
    hold,
    talked: (): boolean => {
      load();

      return [...chats.values()].some(({ record }) => record.items.length > 0);
    },
    written: (): boolean => {
      load();

      return [...chats.values()].some(({ record }) => record.items.some(isWritten));
    },
    setup,
    endRun,
    announce,
    offer,
    offerChat: async (slug: string, text: string, author?: string): Promise<string | null> => (await offerIn(slug, text, author))?.record.id ?? null,
    lastSaid,
    takeBack,
    folderOpened,
    exchange,
    slugOf: (id?: string, author?: string): string | null => ownChat(id, author)?.record.slug ?? null,
    activeId: (): string | undefined => target()?.record.id,
    chatIdOf: (slug: string, author?: string): string | undefined => latestOf(slug, author)?.record.id,
    usageOf: (slug: string): number[] => [...chats.values()].filter((chat) => chat.record.slug === slug).flatMap((chat) => (chat.record.usage ? [chat.record.usage.used] : [])),
    reply,
    team,
    groupOf,
    group: {
      card,
      receive: async (note: GroupNote) => group?.receive(note) ?? refused(NO_GROUPS),
      spend: (run: string) => group?.spent(run) ?? null,
      stop: async (run: string) => group?.stopped(run)
    },
    transcripts: {
      of: (id: string) => {
        load();
        const found = chats.get(id);

        return found ? { slug: found.record.slug ?? null, items: found.record.items } : null;
      },
      ofSlug: (slug: string) => {
        load();

        return [...chats.values()].filter((found) => found.record.slug === slug).map((found) => found.record.items);
      }
    },
    answer,
    permit,
    approvals: (): ApprovalRow[] =>
      [...chats.values()].flatMap((chat) =>
        chat.record.items.flatMap((item) => {
          const one = item.kind === ItemKind.Permission && item.answer === undefined ? unanswered.get(approvalKey(chat.record.id, item.id)) : undefined;

          return item.kind === ItemKind.Permission && one ? [approvalRow({ chat: chat.record.id, agent: chat.record.agent, project: chat.record.slug ?? '', item, openedAt: one.openedAt, ttlMs: deps.approvalExpiryMs?.() ?? DEFAULT_EXPIRY_MS })] : [];
        })
      ),
    close: () => (relay.close(), stopLimits(), [...chats.values()].forEach((c) => (unrest(c), settledAll(c.record.id), c.live?.close(), (c.live = null))))
  };
}
