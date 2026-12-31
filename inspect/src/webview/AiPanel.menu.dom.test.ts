import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiState, DictationState, ToHost } from '../messages';
import { PlanState, PlanWay } from '../plan-login';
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
    plans: [],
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

  it('picks the provider the person just signed in to', () => {
    const row = { agent: AcpId.Claude, label: 'Claude Code', way: PlanWay.PasteCode, state: PlanState.Out, url: null, code: null, problem: null };
    Object.assign(ai, { agent: AcpId.Grok, chat: 'chat-2', state: AiState.Ready, configsHeard: true, plans: [row] });
    const tohost = vi.fn();
    mounted = mount(AiPanel, { target: document.body, props: { context: null, phone: true, column: true, feegoMenu: true, tohost, capture: async () => null } });
    flushSync();
    const press = (id: string) => ((document.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click(), flushSync());
    tapMore();
    press('menu-row-provider');
    press('menu-row-own-plan');
    press('plan-login-start-claude');
    expect(ai.agent).toBe(AcpId.Grok);

    ai.plans = [{ ...row, state: PlanState.In }];
    flushSync();

    expect(ai.agent).toBe(AcpId.Claude);
    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart, agent: AcpId.Claude }));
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

  it('hides the own plan row without plans', () => {
    Object.assign(ai, { agent: AcpId.Claude, chat: 'chat-1', state: AiState.Ready, plans: [] });
    mounted = mount(AiPanel, { target: document.body, props: { context: null, column: true, tohost: vi.fn(), capture: async () => null } });
    flushSync();

    (document.querySelector('[data-testid="ai-agent"]') as HTMLButtonElement).click();
    flushSync();

    expect(document.querySelector('[data-testid="ai-own-plan"]')).toBeNull();
  });

  it('opens PlanLogin from the own plan row and posts a pasted code once', () => {
    Object.assign(ai, {
      agents: [
        { id: AcpId.Feega, label: 'Feega', installed: true, adapter: false, install: '' },
        { id: AcpId.Codex, label: 'Codex', installed: false, adapter: false, install: 'npm i -g @openai/codex' }
      ],
      agent: AcpId.Feega,
      chat: 'chat-1',
      state: AiState.Ready,
      plans: [
        { agent: AcpId.Claude, label: 'Claude', way: PlanWay.PasteCode, state: PlanState.Waiting, url: 'https://claude.ai/login', code: null, problem: null }
      ]
    });
    const tohost = vi.fn();

    mounted = mount(AiPanel, { target: document.body, props: { context: null, column: true, tohost, capture: async () => null } });
    flushSync();

    (document.querySelector('[data-testid="ai-agent"]') as HTMLButtonElement).click();
    flushSync();

    expect(document.querySelector('[data-testid="ai-agent-missing"]')).toBeNull();
    const ownPlan = document.querySelector('[data-testid="ai-own-plan"]') as HTMLButtonElement | null;
    expect(ownPlan).not.toBeNull();
    ownPlan!.click();
    flushSync();

    const input = document.querySelector('[data-testid="plan-login-code"]') as HTMLInputElement;
    input.value = 'SECRET-123';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    flushSync();

    const calls = tohost.mock.calls.map(([msg]) => msg).filter((msg) => msg.kind === ToHost.PlanCode);
    expect(calls).toEqual([{ kind: ToHost.PlanCode, agent: AcpId.Claude, code: 'SECRET-123' }]);
  });
});
