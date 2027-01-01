import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanState, PlanWay, type PlanRow } from '../transport/types';
import { consentNeeded } from './ai-consent';

const saved = new Map<string, string>();

vi.mock('../persisted', () => ({
  persisted: {
    get: async (key: string) => saved.get(key) ?? null,
    set: async (key: string, value: string) => void saved.set(key, value),
    remove: async (key: string) => void saved.delete(key)
  }
}));

const {
  AgentChoiceState,
  activeAgent,
  agentChoices,
  chatProviderOf,
  chooseCloudAgent,
  cloudAgentState,
  cloudStartLine,
  connectedOf,
  forgetCloudAgent,
  nextCloudAgent,
  seenPlans
} = await import('./cloud-agent');

const row = (agent: string, label: string, state: PlanState): PlanRow => ({
  agent,
  label,
  way: PlanWay.PasteCode,
  state,
  url: null,
  code: null,
  problem: null
});

beforeEach(async () => {
  saved.clear();
  await forgetCloudAgent();
});

describe('cloud agent rules', () => {
  it('uses the chosen agent only while it is connected', () => {
    expect(activeAgent({ accounts: [{ agent: 'claude', label: 'Claude' }], chosen: 'claude' })).toBe('claude');
    expect(activeAgent({ accounts: [], chosen: 'claude' })).toBe('feega');
    expect(activeAgent({ accounts: [{ agent: 'codex', label: 'Codex' }], chosen: 'claude' })).toBe('feega');
  });

  it('picks a newly connected account automatically', () => {
    const start = { accounts: [], chosen: 'feega' };
    const next = nextCloudAgent(start, [{ agent: 'claude', label: 'Claude' }]);

    expect(next).toEqual({ accounts: [{ agent: 'claude', label: 'Claude' }], chosen: 'claude' });
  });

  it('picks the account the person tapped when several are already connected', () => {
    const both = [{ agent: 'claude', label: 'Claude' }, { agent: 'codex', label: 'Codex' }];

    expect(nextCloudAgent({ accounts: [], chosen: 'feega' }, both, 'codex').chosen).toBe('codex');
    expect(nextCloudAgent({ accounts: [], chosen: 'feega' }, [both[0]], 'codex').chosen).toBe('claude');
  });

  it('keeps the chosen account when the connected list has no new account', () => {
    const start = {
      accounts: [
        { agent: 'claude', label: 'Claude' },
        { agent: 'codex', label: 'Codex' }
      ],
      chosen: 'claude'
    };
    const next = nextCloudAgent(start, [
      { agent: 'claude', label: 'Claude' },
      { agent: 'codex', label: 'Codex' }
    ]);

    expect(next.chosen).toBe('claude');
  });

  it('falls back to feega when the chosen account is disconnected', () => {
    const start = {
      accounts: [
        { agent: 'claude', label: 'Claude' },
        { agent: 'codex', label: 'Codex' }
      ],
      chosen: 'claude'
    };
    const next = nextCloudAgent(start, [{ agent: 'codex', label: 'Codex' }]);

    expect(next).toEqual({ accounts: [{ agent: 'codex', label: 'Codex' }], chosen: 'feega' });
    expect(activeAgent(next)).toBe('feega');
  });

  it('counts only rows with state In as connected', () => {
    const rows = [
      row('claude', 'Claude', PlanState.In),
      row('codex', 'Codex', PlanState.Out),
      row('gemini', 'Gemini', PlanState.Waiting),
      row('grok', 'Grok', PlanState.Failed)
    ];

    expect(connectedOf(rows)).toEqual([{ agent: 'claude', label: 'Claude' }]);
  });

  it('persists plan updates and forgets everything on sign out', async () => {
    await seenPlans([row('claude', 'Claude', PlanState.In)]);
    expect(cloudAgentState()).toEqual({ accounts: [{ agent: 'claude', label: 'Claude' }], chosen: 'claude' });
    expect(saved.size).toBe(1);

    await chooseCloudAgent('feega');
    expect(cloudAgentState().chosen).toBe('feega');

    await forgetCloudAgent();
    expect(cloudAgentState()).toEqual({ accounts: [], chosen: 'feega' });
    expect(saved.size).toBe(0);
  });

  it('shows the chosen account label and last model when using an own account', () => {
    const state = { accounts: [{ agent: 'claude', label: 'Claude' }], chosen: 'claude' };

    expect(cloudStartLine(state, [], { claude: 'Opus 4' })).toBe('Claude · Opus 4');
    expect(cloudStartLine(state, [], {})).toBe('Claude');
    expect(cloudStartLine({ accounts: [], chosen: 'feega' }, [], { feega: 'Sonnet 4' })).toBe('Feega Cloud · Sonnet 4');
  });

  it('lists fixed choices in order before any other connected account', () => {
    expect(agentChoices({ accounts: [], chosen: 'feega' })).toEqual([
      { agent: 'feega', label: 'Feega', state: AgentChoiceState.Included },
      { agent: 'claude', label: 'Claude Code', state: AgentChoiceState.NotConnected },
      { agent: 'codex', label: 'Codex', state: AgentChoiceState.NotConnected },
      { agent: 'opencode', label: 'OpenCode', state: AgentChoiceState.NotConnected }
    ]);
  });

  it('marks connected fixed accounts and appends extra connected accounts', () => {
    const state = {
      accounts: [
        { agent: 'gemini', label: 'Gemini CLI' },
        { agent: 'codex', label: 'Codex' },
        { agent: 'feega', label: 'Feega' },
        { agent: 'opencode', label: 'OpenCode' }
      ],
      chosen: 'codex'
    };

    expect(agentChoices(state)).toEqual([
      { agent: 'feega', label: 'Feega', state: AgentChoiceState.Included },
      { agent: 'claude', label: 'Claude Code', state: AgentChoiceState.NotConnected },
      { agent: 'codex', label: 'Codex', state: AgentChoiceState.Connected },
      { agent: 'opencode', label: 'OpenCode', state: AgentChoiceState.Connected },
      { agent: 'gemini', label: 'Gemini CLI', state: AgentChoiceState.Connected }
    ]);
  });
});

describe('provider used for consent', () => {
  it('uses the own account agent for a Cloud new chat', () => {
    const provider = chatProviderOf({
      bound: false,
      moveProvider: 'feega',
      cloudAgent: 'claude',
      isNew: true,
      targetProvider: 'codex',
      infoAgent: ''
    });

    expect(provider).toBe('claude');
    expect(consentNeeded({ provider, granted: ['feega'] })).toBe(true);
    expect(consentNeeded({ provider, granted: ['claude'] })).toBe(false);
  });

  it('uses feega for a Cloud new chat without an own account', () => {
    const provider = chatProviderOf({
      bound: false,
      moveProvider: 'codex',
      cloudAgent: 'feega',
      isNew: true,
      targetProvider: 'codex',
      infoAgent: ''
    });

    expect(provider).toBe('feega');
    expect(consentNeeded({ provider, granted: ['claude'] })).toBe(true);
    expect(consentNeeded({ provider, granted: ['feega'] })).toBe(false);
  });

  it('prefers the move destination provider when bound', () => {
    const provider = chatProviderOf({
      bound: true,
      moveProvider: 'feega',
      cloudAgent: 'claude',
      isNew: true,
      targetProvider: 'codex',
      infoAgent: 'claude'
    });

    expect(provider).toBe('feega');
  });

  it('keeps the computer target provider outside Cloud', () => {
    const provider = chatProviderOf({
      bound: false,
      moveProvider: '',
      cloudAgent: null,
      isNew: true,
      targetProvider: 'codex',
      infoAgent: ''
    });

    expect(provider).toBe('codex');
  });
});
