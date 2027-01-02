import { applyChange, RESYNC_REQUEST_PREFIX, stillLocal, type Mirror } from '../../../packages/chat-mirror/src';
import { AiState, ToHost, ToView, type AiCredits, type ChatRow, type HostMessage, type ViewMessage } from '../messages';
import { NO_COMPACT, type CompactSettings } from '../host/ai/auto-compact';
import type { AcpAgent } from '../host/ai/acp-agents';
import { AgentEventKind, type ConfigView, type ModeView, type Picture } from '../host/ai/agent-session';
import { Policy } from '../host/ai/permission-policy';
import type { AgentTools } from '../host/ai/agent-tools-types';
import type { MemoryView } from '../memory/memory-view';
import type { Goal } from '../goals/goals';
import type { NeverEntry } from '../never-again/never-again';
import type { ProposedSkill } from '../host/ai/skills/skill-proposals';
import { answered, heard, ItemKind, said, type Item } from '../host/ai/transcript';
import type { QueuedView } from '../host/ai/message-queue';
import { NO_UPGRADE, type Upgrade } from '../host/ai/model-upgrade';
import type { ContextUsage } from './context-usage';
import type { RunView } from '../host/agent-runs/run-view';
import type { CommandView, SubagentView } from '../host/ai/subagents';
import type { Entered } from '../host/agent-runs/entry';
import { configsAfterEvent, configsAfterSwitch } from './agent-configs';
import { IDLE, type TreeSwitch } from '../host/tree-switch';
import type { Pasted } from '../pasted-text';

export const ai = $state<{ usage: ContextUsage | null; agents: AcpAgent[]; compact: CompactSettings; credits: AiCredits | null; creditsHeard: boolean; state: AiState; agent: string | null; items: Item[]; mirror: Mirror<Item> | null; typed: string; shown: boolean; modes: ModeView[]; mode: string | null; configs: ConfigView[]; configsHeard: boolean; policy: Policy; skills: ProposedSkill[]; tools: Record<string, AgentTools>; memory: Record<string, MemoryView>; neverAgain: NeverEntry[]; goals: Goal[]; chats: ChatRow[]; chat: string | null; images: boolean; listed: boolean; agentsHeard: boolean; picked: { name: string; data: string }[]; pictures: Record<string, Picture>; missing: Record<string, true>; draft: string | null; pasted: Pasted[]; runs: RunView[]; subagents: SubagentView[]; commands: CommandView[]; entered: Entered | null; switching: TreeSwitch; run: boolean; sending: boolean; runContext: string | null; queue: QueuedView[]; upgrade: Upgrade }>({ usage: null, agents: [], compact: NO_COMPACT, credits: null, creditsHeard: false, state: AiState.Idle, agent: null, items: [], mirror: null, modes: [], mode: null, configs: [], configsHeard: false, policy: Policy.Auto, skills: [], tools: {}, memory: {}, neverAgain: [], goals: [], chats: [], chat: null, images: false, listed: false, agentsHeard: false, picked: [], pictures: {}, missing: {}, draft: null, pasted: [], typed: '', shown: false, runs: [], subagents: [], commands: [], entered: null, switching: IDLE, run: false, sending: false, runContext: null, queue: [], upgrade: NO_UPGRADE });

export type ChatState = { usage: ContextUsage | null; chat: string | null; state: AiState; agent: string | null; items: Item[]; mirror: Mirror<Item> | null; modes: ModeView[]; mode: string | null; configs: ConfigView[]; configsHeard: boolean; images: boolean; draft: string | null; pasted: Pasted[]; typed: string; shown: boolean; queue: QueuedView[]; upgrade: Upgrade };

export function chatState(): ChatState {
  const store = $state<ChatState>({ usage: null, chat: null, state: AiState.Idle, agent: null, items: [], mirror: null, modes: [], mode: null, configs: [], configsHeard: false, images: false, draft: null, pasted: [], typed: '', shown: false, queue: [], upgrade: NO_UPGRADE });

  return store;
}

const columns: ChatState[] = [];
const requests = new Map<string, ChatState>();
let requested = 0;
let localRows: ChatRow[] = [];
let farRows: ChatRow[] = [];

const mergedRows = (): ChatRow[] => [...localRows, ...farRows.filter((far) => !localRows.some((local) => local.id === far.id))];

export const aiFar = (rows: ChatRow[]): void => {
  farRows = rows;
  ai.chats = mergedRows();
};

let resend: (message: HostMessage) => void = () => undefined;

export const aiResync = (send: (message: HostMessage) => void) => (resend = send);

function askAgain(store: ChatState) {
  store.mirror = null;
  const request = `${RESYNC_REQUEST_PREFIX}${++requested}`;
  requests.set(request, store);
  resend({ kind: ToHost.AiOpen, chat: store.chat!, request });
}

const arrivals = new Map<string, (chat: string) => void>();
const held = new Set<ChatState>();

export const hold = (store: ChatState) => void held.add(store);

export const isHeld = (store: ChatState): boolean => held.has(store);

export const release = (store: ChatState) => void held.delete(store);

export function claim(store: ChatState, onChat?: (chat: string) => void): string {
  if (!columns.includes(store)) {
    columns.push(store);
  }
  const request = `request-${++requested}`;
  requests.set(request, store);
  onChat && arrivals.set(request, onChat);

  return request;
}

export const unclaim = (store: ChatState): void => [...requests].filter(([, one]) => one === store).forEach(([request]) => requests.delete(request));

export function forget(store: ChatState) {
  columns.splice(0, columns.length, ...columns.filter((one) => one !== store));
  unclaim(store);
}

type Snapshot = Extract<ViewMessage, { kind: ToView.AiChat }>;

function snapshotInto(store: ChatState, message: Snapshot) {
  const same = store.chat === message.chat;
  store.chat = message.chat;
  store.shown = true;
  store.agent = message.agent ?? null;
  store.state = message.state;
  const kept = same ? stillLocal(store.items, message.items) : [];
  store.mirror = message.epoch ? { epoch: message.epoch, seq: message.seq ?? 0, items: message.items } : null;
  store.items = [...message.items, ...kept];
  store.modes = message.modes;
  store.mode = message.mode;
  store.configs = message.configs;
  store.configsHeard = message.configs.length > 0;
  store.images = message.images ?? false;
  store.usage = message.usage ?? null;
  store.queue = message.queue ?? [];
  store.upgrade = message.upgrade ?? NO_UPGRADE;
}

function eventInto(store: ChatState, message: Extract<ViewMessage, { kind: ToView.AiEvent }>) {
  if (message.event.kind === AgentEventKind.Modes) {
    store.modes = message.event.available;
    store.mode = message.event.current;
  } else if (message.event.kind === AgentEventKind.Usage) {
    store.usage = { used: message.event.used, size: message.event.size };
  } else if (message.event.kind === AgentEventKind.Config) {
    store.configs = configsAfterEvent({ shown: store.agent, from: message.agent, held: store.configs, options: message.event.options });
    if (!message.agent || message.agent === store.agent) {
      store.configsHeard = true;
    }
  } else if (!store.mirror) {
    store.items = heard(store.items, message.event);
  } else if (message.local) {
    store.items = heard(store.items, message.event).map((item, at) => (at < store.items.length ? item : { ...item, local: true as const }));
  }
}

function changeInto(store: ChatState, { epoch, change }: Extract<ViewMessage, { kind: ToView.AiChange }>) {
  if (!store.mirror) {
    return;
  }
  const next = applyChange($state.snapshot(store.mirror) as Mirror<Item>, epoch, change);
  if (!next) {
    askAgain(store);
    return;
  }
  store.items = [...next.items, ...stillLocal(store.items, next.items)];
  store.mirror = next;
}

const mine = (store: ChatState, chat: string | undefined): boolean => (store === ai ? chat === undefined || chat === ai.chat : chat !== undefined && chat === store.chat);

const owners = (): ChatState[] => [...new Set([ai, ...columns])];

export function aiHeard(message: ViewMessage) {
  if (message.kind === ToView.AiAgents) {
    ai.agents = message.agents;
    message.compact && (ai.compact = message.compact);
    ai.agentsHeard = true;
  } else if (message.kind === ToView.AiCredits) {
    ai.credits = message.credits;
    ai.creditsHeard = true;
  } else if (message.kind === ToView.AiChats) {
    localRows = message.chats;
    ai.chats = mergedRows();
    ai.listed = true;
  } else if (message.kind === ToView.AiChat) {
    const asked = message.request ? requests.get(message.request) : undefined;
    if (message.request && !asked) {
      return;
    }
    message.request && requests.delete(message.request);
    if (message.request?.startsWith(RESYNC_REQUEST_PREFIX) && asked!.chat !== message.chat) {
      return;
    }
    const wanted = message.request !== undefined && arrivals.has(message.request);
    const shown = (asked ? [asked] : columns.filter((store) => store.chat === message.chat)).filter((store) => wanted || !held.has(store));
    wanted && shown.forEach(unclaim);
    shown.forEach((store) => snapshotInto(store, message));
    const foreign = message.elsewhere && ai.chat !== message.chat;
    !asked && shown.length === 0 && !foreign && !held.has(ai) && snapshotInto(ai, message);
    if (message.request) {
      const arrived = arrivals.get(message.request);
      arrivals.delete(message.request);
      message.chat && arrived?.(message.chat);
    }
  } else if (message.kind === ToView.AiState) {
    owners().filter((store) => mine(store, message.chat)).forEach((store) => {
      if ((message.agent ?? store.agent) !== store.agent) {
        store.configsHeard = false;
      }
      store.configs = configsAfterSwitch({ was: store.agent, now: message.agent ?? store.agent, held: store.configs });
      store.state = message.state;
      store.agent = message.agent ?? null;
      store.images = message.images ?? store.images;
    });
  } else if (message.kind === ToView.AiQueue) {
    owners().filter((store) => mine(store, message.chat)).forEach((store) => {
      store.queue = message.queue;
    });
  } else if (message.kind === ToView.AiUpgrade) {
    owners().filter((store) => mine(store, message.chat)).forEach((store) => {
      store.upgrade = message.upgrade;
    });
  } else if (message.kind === ToView.AiImageData) {
    ai.pictures = { ...ai.pictures, [message.hash]: { mimeType: message.mimeType, data: message.data } };
  } else if (message.kind === ToView.AiImageMissing) {
    ai.missing = { ...ai.missing, [message.hash]: true };
  } else if (message.kind === ToView.AiImagePicked) {
    ai.picked = [...ai.picked, { name: message.name, data: message.data }];
  } else if (message.kind === ToView.AgentRuns) {
    ai.runs = message.runs;
  } else if (message.kind === ToView.Subagents) {
    ai.subagents = message.subagents;
    ai.commands = message.commands ?? [];
  } else if (message.kind === ToView.AgentEntered) {
    ai.entered = message.entered;
  } else if (message.kind === ToView.TreeSwitch) {
    ai.switching = message.state;
  } else if (message.kind === ToView.AgentTools) {
    ai.tools = { ...ai.tools, [message.tools.agent]: message.tools };
  } else if (message.kind === ToView.Memory) {
    ai.memory = { ...ai.memory, [message.memory.slug]: message.memory };
  } else if (message.kind === ToView.NeverAgain) {
    ai.neverAgain = message.entries;
  } else if (message.kind === ToView.Goals) {
    ai.goals = message.goals;
  } else if (message.kind === ToView.SkillProposals) {
    ai.skills = message.skills;
  } else if (message.kind === ToView.AiPolicy) {
    ai.policy = message.policy;
  } else if (message.kind === ToView.AiChange) {
    owners().filter((store) => mine(store, message.chat)).forEach((store) => changeInto(store, message));
  } else if (message.kind === ToView.AiEvent) {
    owners().filter((store) => mine(store, message.chat)).forEach((store) => eventInto(store, message));
  }
}

export const aiSaid = (text: string, context: string | null, store: ChatState = ai, mid?: string) => {
  const bubble: Item = { kind: ItemKind.User, text, context, images: [], local: true, ...(mid && { mids: [mid] }) };
  store.items = store.mirror ? [...store.items, bubble] : said(store.items, text, context);
};

export const aiAnswered = (id: string, answer: string, store: ChatState = ai) => (store.items = answered(store.items, id, answer));

export const aiDraft = (text: string, store: ChatState = ai) => (store.draft = text);

export enum RunMode {
  Draft = 'draft',
  Send = 'send'
}

export function aiRun(text: string, pictures: { name: string; data: string }[] = [], context: string | null = null, store: ChatState = ai, mode: RunMode = RunMode.Draft) {
  ai.run = true;
  ai.sending = mode === RunMode.Send;
  ai.runContext = context;
  store.draft = text;
  ai.picked = [...ai.picked, ...pictures];
}
