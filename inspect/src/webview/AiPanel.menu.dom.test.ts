import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiState, DictationState, ToHost, type HostMessage } from '../messages';
import { AcpId } from '../host/ai/acp-agents';
import { ConfigCategory } from '../host/ai/agent-session';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';
import { closeConnectors, connectors } from './connectors.svelte';
import { dictation } from './dictation.svelte';
import { rememberModels } from './feego-pages';

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  localStorage.clear();
  Object.assign(ai, {
    agents: [
      { id: AcpId.Claude, label: 'Claude Code', installed: true, adapter: false, install: '' },
      { id: AcpId.OpenCode, label: 'OpenCode', installed: true, adapter: false, install: '' },
      { id: AcpId.Grok, label: 'Grok Build', installed: true, adapter: false, install: '' }
    ],
    agentsHeard: true,
    credits: null,
    creditsHeard: true,
    listed: true,
    agent: null,
    chat: null,
    state: AiState.Idle,
    items: [],
    configs: [],
    configsHeard: false,
    modes: [],
    mode: null
  });
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  dictation.state = DictationState.Unavailable;
});

const tapMore = () => {
  const btn = document.querySelector('[data-testid="ai-more"]') as HTMLButtonElement | null;
  expect(btn).not.toBeNull();
  btn!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  btn!.dispatchEvent(new Event('pointerup', { bubbles: true }));
  btn!.click();
  flushSync();
};

describe('AiPanel provider, model, and reasoning menus', () => {
  it('auto-picks the preferred provider on the Home screen and wakes models when opening the menu', () => {
    const tohost = vi.fn();
    const onprovider = vi.fn();
    const home = { send: () => true, fresh: false, glows: false, face: null, rows: ['provider'], head: (() => undefined) as never, quiet: true, settling: false, agent: AcpId.OpenCode, onprovider };

    mounted = mount(AiPanel, { target: document.body, props: { context: null, column: true, home, tohost, capture: async () => null } });
    flushSync();

    expect(ai.agent).toBe(AcpId.OpenCode);
    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart, agent: AcpId.OpenCode }));
    expect(document.querySelector('[data-testid="ai-more"] canvas, [data-testid="ai-more"] .badge')).toBeNull();
  });

  it('asks for a new chat when the person clicks New chat', () => {
    Object.assign(ai, { agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready, items: [] });
    const tohost = vi.fn();

    mounted = mount(AiPanel, { target: document.body, props: { context: null, column: true, historyOpen: true, tohost, capture: async () => null } });
    flushSync();
    (document.querySelector('[data-testid="ai-new-chat"]') as HTMLButtonElement).click();
    flushSync();

    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart, agent: AcpId.Claude, newChat: true }));
  });

  it('always shows the reasoning row even before live configs load and always enables search in the model page', () => {
    Object.assign(ai, { agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready, configs: [] });
    const tohost = vi.fn();

    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost, capture: async () => null } });
    flushSync();

    tapMore();

    const reasoningRow = document.querySelector('[data-testid="menu-row-reasoning"]') as HTMLButtonElement | null;
    expect(reasoningRow).not.toBeNull();

    const modelRow = document.querySelector('[data-testid="menu-row-model"]') as HTMLButtonElement | null;
    expect(modelRow).not.toBeNull();
    modelRow!.click();
    flushSync();

    expect(document.querySelector('[data-testid="menu-search"]')).not.toBeNull();
  });

  it('opens the apps to connect from the first page of the menu', () => {
    Object.assign(ai, { agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready });
    closeConnectors();

    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost: vi.fn(), capture: async () => null } });
    flushSync();
    tapMore();
    (document.querySelector('[data-testid="menu-row-apps"]') as HTMLButtonElement).click();

    expect(connectors.open).toBe(true);
  });

  it('shows cached localStorage models immediately while refreshing live models in the background', () => {
    rememberModels(AcpId.OpenCode, [
      { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'cached-1', values: [{ id: 'cached-1', name: 'Cached One', description: '' }, { id: 'cached-2', name: 'Cached Two', description: '' }] }
    ]);
    Object.assign(ai, { agent: AcpId.OpenCode, chat: 'chat-1', state: AiState.Ready, configs: [] });
    const tohost = vi.fn();

    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost, capture: async () => null } });
    flushSync();

    tapMore();
    (document.querySelector('[data-testid="menu-row-model"]') as HTMLButtonElement).click();
    flushSync();

    expect(document.querySelector('[data-testid="menu-row-model-cached-1"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="menu-row-model-cached-2"]')).not.toBeNull();
    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiWake, chat: 'chat-1' }));
  });

  it('shows default and managed by agent without waking when configsHeard is true and configs is empty', () => {
    Object.assign(ai, { agent: AcpId.Grok, chat: 'chat-2', state: AiState.Ready, configs: [], configsHeard: true });
    const tohost = vi.fn();

    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost, capture: async () => null } });
    flushSync();

    tapMore();

    const modelRow = document.querySelector('[data-testid="menu-row-model"]') as HTMLButtonElement | null;
    expect(modelRow?.textContent).toContain('default');
    expect(tohost).not.toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiWake }));

    modelRow!.click();
    flushSync();

    expect(document.querySelector('[data-testid="menu-note-models-none"]')?.textContent).toContain('managed by Grok Build');
    expect(document.querySelector('[data-testid="menu-note-models-loading"]')).toBeNull();
  });

  it('wakes a provider that cannot start only once, and stops saying the models are loading', () => {
    Object.assign(ai, { agent: AcpId.Grok, chat: 'chat-2', state: AiState.Ready });
    const tohost = vi.fn();
    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost, capture: async () => null } });
    flushSync();
    tapMore();

    [AiState.Starting, AiState.Ready, AiState.Starting, AiState.Ready].forEach((state) => {
      ai.state = state;
      flushSync();
    });

    expect(tohost.mock.calls.filter(([message]) => message.kind === ToHost.AiWake)).toHaveLength(1);
    expect(document.querySelector('[data-testid="menu-row-model"]')?.textContent).toContain('its own choice');
  });

  const feega = (installed: boolean) => ({ id: AcpId.Feega, label: 'Feega', installed, adapter: true, install: '' });
  const providerRow = (tohost: ReturnType<typeof vi.fn>) => {
    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost, capture: async () => null } });
    flushSync();
    tapMore();
    (document.querySelector('[data-testid="menu-row-provider"]') as HTMLButtonElement).click();
    flushSync();

    return document.querySelector('[data-testid="menu-row-agent-feega"]') as HTMLButtonElement | null;
  };

  it('offers Feega with a sign in when nobody is signed in, and asks for it on a click', () => {
    Object.assign(ai, { agents: [...ai.agents, feega(false)], credits: null, agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready });
    const tohost = vi.fn();

    const row = providerRow(tohost);
    row?.click();
    flushSync();

    expect(row?.textContent).toContain('sign in');
    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.SignIn });
    expect(ai.agent).toBe(AcpId.Claude);
  });

  it('asks nobody to sign in before the account is known', () => {
    Object.assign(ai, { agents: [...ai.agents, feega(false)], credits: null, creditsHeard: false, agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready });

    expect(providerRow(vi.fn())).toBeNull();
  });

  it('hides Feega when the account is known and its models are off', () => {
    Object.assign(ai, { agents: [...ai.agents, feega(false)], credits: { balance: 0, buyUrl: '', enabled: false }, agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready });

    expect(providerRow(vi.fn())).toBeNull();
  });

  it('lists what to add, the apps and the model on one page', () => {
    Object.assign(ai, { agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready });
    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost: vi.fn(), capture: async () => null } });
    flushSync();
    tapMore();

    const rows = [...document.querySelectorAll('[data-testid="feego-menu"] [data-testid^="menu-row-"]')].map((row) => row.getAttribute('data-testid')!.replace('menu-row-', ''));

    expect(rows.filter((row) => row !== 'photos' && row !== 'shot' && row !== 'selection')).toEqual(['files', 'apps', 'provider', 'model', 'reasoning', 'asks']);
  });

  it('lists the same rows in the main chat and in the other chats', () => {
    const listed = (home?: Record<string, unknown>) => {
      Object.assign(ai, { agent: AcpId.Claude, chat: 'chat-1', state: AiState.Idle, images: false });
      mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, home: home as never, tohost: vi.fn(), capture: async () => null } });
      flushSync();
      tapMore();
      const ids = [...document.querySelectorAll('[data-testid="feego-menu"] [data-testid^="menu-row-"]')].map((row) => row.getAttribute('data-testid')!.replace('menu-row-', ''));
      unmount(mounted);
      mounted = null;
      document.body.innerHTML = '';

      return ids;
    };

    expect(listed()).toEqual(listed({ send: () => false, fresh: false, glows: false, face: null, rows: ['provider'], head: (() => undefined) as never, quiet: true, settling: false }));
    expect(listed()).toEqual(expect.arrayContaining(['photos', 'files', 'shot', 'selection']));
  });

  it('heads the models of each maker in the main menu', () => {
    const value = (id: string, group: string) => ({ id, name: id, description: '', group });
    Object.assign(ai, { agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready, configsHeard: true, configs: [{ id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'opus', values: [value('opus', 'Anthropic'), value('glm', 'Z.ai')] }] });

    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost: vi.fn(), capture: async () => null } });
    flushSync();
    tapMore();
    (document.querySelector('[data-testid="menu-row-model"]') as HTMLButtonElement).click();
    flushSync();

    expect([...document.querySelectorAll('.fm-sub')].map((head) => head.textContent)).toEqual(['Anthropic', 'Z.ai']);
  });

  it('shows the agent shortcuts and opens their menu pages', () => {
    const configs = [
      { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'opus', values: [{ id: 'opus', name: 'Opus 5', description: '' }, { id: 'sonnet', name: 'Sonnet 4', description: '' }] },
      { id: 'effort', name: 'Effort', category: ConfigCategory.Effort, current: 'high', values: [{ id: 'low', name: 'Low', description: '' }, { id: 'high', name: 'High', description: '' }] }
    ];
    Object.assign(ai, { agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready, configs, configsHeard: true });
    const tohost = vi.fn((message: HostMessage) => {
      if (message.kind !== ToHost.AiConfig) {
        return;
      }
      ai.configs = ai.configs.map((config) => (config.id === message.id ? { ...config, current: message.value } : config));
    });

    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost, capture: async () => null } });
    flushSync();

    const row = document.querySelector('[data-testid="ai-agent-shortcuts"]');
    expect(row).not.toBeNull();
    const shortcut = (id: string) => document.querySelector(`[data-shortcut="${id}"]`) as HTMLButtonElement;
    expect([...row!.querySelectorAll('[data-shortcut]')].map((button) => button.getAttribute('data-shortcut'))).toEqual(['provider', 'model', 'reasoning']);
    expect(shortcut('provider').textContent).toContain('Claude Code');
    expect(shortcut('model').textContent).toContain('Opus 5');
    expect(shortcut('reasoning').textContent).toContain('High');

    shortcut('reasoning').click();
    flushSync();
    expect(shortcut('reasoning').getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('[data-testid="menu-back"]')?.textContent).toContain('reasoning');

    shortcut('reasoning').click();
    flushSync();
    expect(document.querySelector('[data-testid="feego-menu"]')).toBeNull();

    shortcut('model').click();
    flushSync();
    (document.querySelector('[data-testid="menu-row-model-sonnet"]') as HTMLButtonElement).click();
    flushSync();
    expect(shortcut('model').textContent).toContain('Sonnet 4');
    expect(document.querySelector('[data-testid="feego-menu"]')).toBeNull();
  });

  it('gives the send place to the mic until there is something to send', () => {
    dictation.state = DictationState.Ready;
    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost: vi.fn(), capture: async () => null } });
    flushSync();
    const find = (id: string) => document.querySelector(`[data-testid="${id}"]`);

    expect(find('ai-mic')).not.toBeNull();
    expect(find('ai-send')).toBeNull();

    const input = find('ai-input') as HTMLTextAreaElement;
    input.value = 'hello';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect(find('ai-mic')).not.toBeNull();
    expect(find('ai-send')).not.toBeNull();
  });
});
