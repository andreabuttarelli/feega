import { beforeEach, describe, expect, it } from 'vitest';
import { AiState, ToHost } from '../messages';
import { AcpId } from '../host/ai/acp-agents';
import { ConfigCategory } from '../host/ai/agent-session';
import { autoPickAgent, homeAgentsFromView, knownModels, matchEffort, modelWakeRequest, onceEach, plainEfforts, rememberChoice, rememberModels } from './feego-pages';

describe('modelWakeRequest', () => {
  it('wakes a held chat when the menu is open and models have not loaded', () => {
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'opencode', state: AiState.Ready, chat: 'chat-2', hasItems: false })).toEqual({ kind: ToHost.AiWake });
  });

  it('waits when a new empty chat has not received its id yet', () => {
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'opencode', state: AiState.Ready, chat: null, hasItems: false })).toBeNull();
  });

  it('starts an idle empty chat when the menu opens', () => {
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'codex', state: AiState.Idle, chat: null, hasItems: false, slug: 'designer' })).toEqual({ kind: ToHost.AiStart, agent: 'codex', slug: 'designer' });
  });

  it('switches an idle chat that already has items', () => {
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'codex', state: AiState.Idle, chat: 'chat-1', hasItems: true })).toEqual({ kind: ToHost.AiSwitch, agent: 'codex' });
  });

  it('returns null when models are already loaded, menu is closed, or chat is starting or busy', () => {
    expect(modelWakeRequest({ open: true, hasModel: true, agent: 'opencode', state: AiState.Ready, chat: 'chat-2', hasItems: false })).toBeNull();
    expect(modelWakeRequest({ open: false, hasModel: false, agent: 'opencode', state: AiState.Ready, chat: 'chat-2', hasItems: false })).toBeNull();
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'opencode', state: AiState.Starting, chat: 'chat-2', hasItems: false })).toBeNull();
    expect(modelWakeRequest({ open: true, hasModel: false, agent: 'opencode', state: AiState.Busy, chat: 'chat-2', hasItems: false })).toBeNull();
    expect(modelWakeRequest({ open: true, hasModel: false, agent: null, state: AiState.Ready, chat: 'chat-2', hasItems: false })).toBeNull();
  });
});

describe('one wake for each opening of the menu', () => {
  const wake = { kind: ToHost.AiWake } as const;

  it('asks once for a provider that never comes up, and again when the menu reopens', () => {
    const once = onceEach();

    expect([once.first(wake, 'feega', 'chat-1'), once.first(wake, 'feega', 'chat-1')]).toEqual([true, false]);
    expect(once.first(wake, 'claude', 'chat-1')).toBe(true);
    once.clear();
    expect(once.first(wake, 'feega', 'chat-1')).toBe(true);
  });
});

describe('homeAgentsFromView and autoPickAgent', () => {
  it('maps installed and uninstalled home agents to AcpAgent rows', () => {
    const mapped = homeAgentsFromView({
      agents: [{ id: 'claude', label: 'Claude Code' }, { id: 'opencode', label: 'OpenCode' }],
      moreAgents: [{ id: 'codex', label: 'Codex', install: 'npm i -g @openai/codex' }]
    });

    expect(mapped).toEqual([
      { id: 'claude', label: 'Claude Code', installed: true, adapter: false, install: '' },
      { id: 'opencode', label: 'OpenCode', installed: true, adapter: false, install: '' },
      { id: 'codex', label: 'Codex', installed: false, adapter: false, install: 'npm i -g @openai/codex' }
    ]);
  });

  it('auto-picks preferred installed agent on Home screen (quiet=true), but skips inside a desktop project (quiet=false)', () => {
    const agents = [
      { id: AcpId.Claude, label: 'Claude Code', installed: true, adapter: false, install: '' },
      { id: AcpId.OpenCode, label: 'OpenCode', installed: true, adapter: false, install: '' }
    ];

    expect(autoPickAgent({ hasHome: true, homeQuiet: true, autoPicked: false, listed: true, current: null, agents, chats: [], preferred: 'opencode' })).toBe('opencode');
    expect(autoPickAgent({ hasHome: true, homeQuiet: false, autoPicked: false, listed: true, current: null, agents, chats: [], preferred: 'opencode' })).toBeNull();
    expect(autoPickAgent({ hasHome: false, homeQuiet: false, autoPicked: false, listed: true, current: null, agents, chats: [], preferred: null })).toBe('claude');
  });
});

describe('plainEfforts and cached model choice', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    globalThis.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      length: 0
    };
  });

  it('provides default reasoning options and matches live effort ids', () => {
    expect(plainEfforts().map((one) => one.id)).toEqual(['low', 'medium', 'high']);
    expect(matchEffort([{ id: 'xhigh', name: 'Extra High' }, { id: 'high', name: 'High' }], 'high')?.id).toBe('high');
  });

  it('updates cached model selection in localStorage immediately', () => {
    rememberModels('opencode', [
      { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'a', values: [{ id: 'a', name: 'Alpha', description: '' }, { id: 'b', name: 'Beta', description: '' }] }
    ]);
    rememberChoice('opencode', ConfigCategory.Model, 'b');

    expect(knownModels('opencode')[0]?.current).toBe('b');
  });
});
