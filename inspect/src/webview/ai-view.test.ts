import { describe, expect, it } from 'vitest';
import { AiState } from '../messages';
import { ConfigCategory, ToolStatus } from '../host/ai/agent-session';
import { Policy } from '../host/ai/permission-policy';
import { AcpId, type AcpAgent } from '../host/ai/acp-agents';
import { CreditsAction, CreditsLevel, Dot, shownBlock, creditsOffersOf, SendBlock, LOW_CREDITS, agoOf, creditsLineOf, creditsUsedPercent, defaultAgent, isDanger, rulesOff, isThinking, isStarting, markOf, pickerOf, sendBlock, valueName, shortRole, placeholderOf, statusOf, BLOCK_MESSAGES, MenuRowId, menuRows, modelChip } from './ai-view';
import { ItemKind, PeerKind } from '../host/ai/transcript';

describe('the Feega credits line', () => {
  const buyUrl = 'https://oh.test/app/settings/billing';
  const credits = (balance: number) => ({ balance, buyUrl, enabled: true });

  it('asks for a sign-in while the balance is unknown', () => {
    expect(creditsLineOf(null)).toEqual({ text: 'Sign in to use Feega credits', buy: false, level: CreditsLevel.Unknown });
  });

  it('shows the balance and no buy link while there is plenty', () => {
    expect(creditsLineOf(credits(1234))).toEqual({ text: '1,234 credits', buy: false, level: CreditsLevel.Plenty });
  });

  it('warns and offers to buy once the balance is at the low mark or below', () => {
    expect(creditsLineOf(credits(LOW_CREDITS))).toEqual({ text: `${LOW_CREDITS} credits`, buy: true, level: CreditsLevel.Low });
    expect(creditsLineOf(credits(1))).toMatchObject({ buy: true, level: CreditsLevel.Low });
  });

  it('says out at zero', () => {
    expect(creditsLineOf(credits(0))).toEqual({ text: '0 credits', buy: true, level: CreditsLevel.Out });
  });

  it('warns while there is still room for a few dozen small edits', () => {
    expect(LOW_CREDITS).toBeGreaterThanOrEqual(100);
  });

  it('says how much of the balance is this month when there is a monthly plan', () => {
    expect(creditsLineOf({ ...credits(1240), monthly: 800 }).text).toBe('1,240 credits, 800 this month');
    expect(creditsLineOf({ ...credits(1240), monthly: 0 }).text).toBe('1,240 credits');
  });
});

describe('what the editor says about machines when the credits run out', () => {
  const credits = { balance: 0, buyUrl: 'https://oh.test/app/settings/billing', enabled: true };

  it('says until when they stay on, in the person\'s own time', () => {
    const line = creditsLineOf({ ...credits, machinesStopAt: '2026-12-23T15:30:00.000Z' }, Date.parse('2026-12-23T15:00:00.000Z'));

    expect(line.notice).toMatch(/^Your credits are out\. Your machines stay on until (tomorrow at )?\d{2}:\d{2}, then sleep once your work is safe\. Your own computer and your own agents keep working\.$/);
  });

  it('says nothing about machines when none waits', () => {
    expect(creditsLineOf(credits).notice).toBeUndefined();
  });
});

describe('one block when the credits run out', () => {
  const NOTICE = 'Your credits are out.';

  it('hides the out of credits block while the machines notice speaks, so there is one Top up', () => {
    expect(shownBlock(SendBlock.OutOfCredits, NOTICE)).toBeNull();
  });

  it('keeps the out of credits block when no machine waits', () => {
    expect(shownBlock(SendBlock.OutOfCredits, undefined)).toBe(SendBlock.OutOfCredits);
  });

  it('keeps every other block as it is', () => {
    expect(shownBlock(SendBlock.NoAgent, NOTICE)).toBe(SendBlock.NoAgent);
    expect(shownBlock(null, NOTICE)).toBeNull();
  });

  it('says what still works for free in the notice', () => {
    const credits = { balance: 0, buyUrl: 'https://oh.test/b', enabled: true, machinesStopAt: '2026-12-23T15:30:00.000Z' };

    expect(creditsLineOf(credits, Date.parse('2026-12-23T15:00:00.000Z')).notice).toContain('Your own computer and your own agents keep working.');
  });
});

describe('what the editor offers when the credits run out', () => {
  const base = { balance: 0, buyUrl: 'https://oh.test/app/settings/billing#top-up', planUrl: 'https://oh.test/app/settings/billing#ai-credits-plan', enabled: true };

  it('offers the plan first and the top up second', () => {
    expect(creditsOffersOf({ ...base, plan: true })).toEqual([
      { action: CreditsAction.ChangePlan, label: 'Change plan', url: base.planUrl },
      { action: CreditsAction.TopUp, label: 'Top up', url: base.buyUrl }
    ]);
  });

  it('names the second offer after what the team can do', () => {
    expect(creditsOffersOf({ ...base, plan: false })[0].label).toBe('Monthly plans');
  });

  it('offers only the top up when the server knows no plans', () => {
    expect(creditsOffersOf({ balance: 0, buyUrl: base.buyUrl, enabled: true }).map((offer) => offer.action)).toEqual([CreditsAction.TopUp]);
  });

  it('offers nothing before the balance is known', () => {
    expect(creditsOffersOf(null)).toEqual([]);
  });
});

describe('sending with Feega credits', () => {
  const base = { agent: AcpId.Feega as string, detected: 1, state: AiState.Ready };
  const credits = (balance: number) => ({ balance, buyUrl: 'https://oh.test/buy', enabled: true });

  it('is blocked at zero, with the message kept for after the purchase', () => {
    expect(sendBlock({ ...base, credits: credits(0) })).toBe(SendBlock.OutOfCredits);
    expect(BLOCK_MESSAGES[SendBlock.OutOfCredits]).toMatch(/message is kept/i);
  });

  it('is open with a low but positive balance', () => {
    expect(sendBlock({ ...base, credits: credits(3) })).toBeNull();
  });

  it('is open while the balance is not known yet, so a slow answer never blocks typing', () => {
    expect(sendBlock({ ...base, credits: null })).toBeNull();
  });

  it('never blocks another provider for a Feega balance', () => {
    expect(sendBlock({ ...base, agent: AcpId.Claude, credits: credits(0) })).toBeNull();
  });
});

describe('the agent status', () => {
  it('is green when ready and amber while working', () => {
    expect(statusOf(AiState.Ready).dot).toBe(Dot.Green);
    expect(statusOf(AiState.Busy)).toEqual({ label: 'Working…', dot: Dot.Amber });
  });
});

describe('the role by the name', () => {
  it('is the first few words of it', () => {
    expect(shortRole('CTO')).toBe('CTO');
    expect(shortRole('Leads the team: UI, UX, copy')).toBe('Leads the team');
  });
});

describe('the composer placeholder', () => {
  it('names the agent alone when nothing is selected', () => {
    expect(placeholderOf('Feego')).toBe('Ask Feego…');
    expect(placeholderOf('Feego', 'Feega page\npage: /\npreview: 1280px')).toBe('Ask Feego…');
  });

  it('names the element only when one is selected', () => {
    expect(placeholderOf('Feego', 'Feega selection\nsource: src/a.tsx:1:2\nselector: button\npage: /')).toBe('Ask Feego about this element…');
    expect(placeholderOf('Feego', 'Feega selection: 3 elements\npage: /')).toBe('Ask Feego about these elements…');
  });

  it('stays an invitation to type when there is no agent', () => {
    expect(placeholderOf(null)).toBe('Ask an agent…');
  });

  it('says board when the context is a board with nothing selected', () => {
    expect(placeholderOf('Claude Code', 'Board: Pricing (pricing)\nselected: none (2 items on the board)')).toBe('Ask Claude Code about this board…');
  });

  it('names the one selected item on a board', () => {
    const context = 'Board: Pricing (pricing)\nselected:\n- a (doc) "Launch notes" at 1,2 size 3x4';

    expect(placeholderOf('Claude Code', context)).toBe('Ask Claude Code about Launch notes…');
  });

  it('says board when several items are selected', () => {
    const context = 'Board: Pricing (pricing)\nselected:\n- a (doc) "A" at 1,2 size 3x4\n- b (doc) "B" at 1,2 size 3x4';

    expect(placeholderOf('Claude Code', context)).toBe('Ask Claude Code about this board…');
  });
});

describe('the agent mark', () => {
  it('uses the real logo when there is one', () => {
    expect(markOf('claude', 'Claude Code').logo?.label).toBe('Claude Code');
  });

  it('has a real logo for every agent in the picker', () => {
    const ids = Object.values(AcpId);

    expect(ids.filter((id) => markOf(id, id).logo === null)).toEqual([]);
  });

  it('falls back to the initial for an unknown agent', () => {
    expect(markOf('mystery', 'Mystery')).toEqual({ logo: null, initial: 'M' });
  });
});

describe('the thinking indicator', () => {
  const tool = { kind: ItemKind.Tool as const, tool: { id: 't', title: 'x', kind: 'edit', status: ToolStatus.Running, diffs: [] } };

  it('shows after sending until the agent answers', () => {
    expect(isThinking(true, [{ kind: ItemKind.User, text: 'hi', context: null }])).toBe(true);
    expect(isThinking(true, [tool])).toBe(true);
    expect(isThinking(true, [{ kind: ItemKind.Peer, from: { slug: 'copy-editor', name: 'Copy Editor', provider: 'claude' }, peer: PeerKind.Message, text: 'hi' }])).toBe(true);
  });

  it('hides while text streams and when idle', () => {
    expect(isThinking(true, [{ kind: ItemKind.Agent, text: 'Hel' }])).toBe(false);
    expect(isThinking(false, [])).toBe(false);
  });
});

describe('the rules-off notice', () => {
  it.each([
    ['auto', true],
    ['bypassPermissions', true],
    ['default', false],
    ['plan', false],
    [null, false]
  ])('mode %s -> %s', (mode, off) => {
    expect(rulesOff(mode)).toBe(off);
  });
});

describe('the permission danger', () => {
  it('does not warn for Auto, whose hard blocks and rules still apply', () => {
    expect(isDanger(Policy.Auto)).toBe(false);
    expect(isDanger(Policy.Edits)).toBe(false);
  });
});

describe('the add context menu rows', () => {
  const modes = [{ id: 'plan', name: 'Plan', description: '' }];

  it('lists approvals, mode and agent with their current values', () => {
    expect(menuRows({ modes, mode: 'plan', policy: Policy.Edits, agent: 'Claude Code' })).toEqual([
      { id: MenuRowId.Approvals, label: 'Approvals', value: 'Allow edits, ask for commands' },
      { id: MenuRowId.Mode, label: 'Mode', value: 'Plan' },
      { id: MenuRowId.Agent, label: 'Agent', value: 'Claude Code' }
    ]);
  });

  it('has no mode row when the agent has no modes', () => {
    expect(menuRows({ modes: [], mode: null, policy: Policy.Ask, agent: 'Codex' }).map((row) => row.id)).toEqual([MenuRowId.Approvals, MenuRowId.Agent]);
  });

  it('has only approvals when no agent is selected', () => {
    expect(menuRows({ modes: [], mode: null, policy: Policy.Ask, agent: null })).toEqual([{ id: MenuRowId.Approvals, label: 'Approvals', value: 'Ask every time' }]);
  });
});

describe('the model chip', () => {
  const model = { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'opus', values: [{ id: 'opus', name: 'Opus 5.5', description: '' }] };
  const effort = { id: 'effort', name: 'Reasoning', category: ConfigCategory.Effort, current: 'low', values: [{ id: 'low', name: 'Low', description: '' }] };

  it('reads the model normal and the effort muted', () => {
    expect(modelChip([effort, model])).toEqual([
      { text: 'Opus 5.5', muted: false },
      { text: 'Low', muted: true }
    ]);
  });

  it('shows only the part the agent has', () => {
    expect(modelChip([effort])).toEqual([{ text: 'Low', muted: true }]);
    expect(modelChip([])).toEqual([]);
  });
});

describe('agoOf', () => {
  const now = Date.UTC(2026, 10, 25, 12);

  it.each([
    [30_000, 'now'],
    [5 * 60_000, '5m'],
    [3 * 3_600_000, '3h'],
    [2 * 86_400_000, '2d'],
    [40 * 86_400_000, '5w']
  ])('says how long ago %i ms was', (elapsed, label) => {
    expect(agoOf(now, now - elapsed)).toBe(label);
  });
});

describe('the model and effort pickers', () => {
  const model = { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'haiku', values: [{ id: 'haiku', name: 'Haiku', description: '' }] };
  const effort = { id: 'reasoning_effort', name: 'Reasoning effort', category: ConfigCategory.Effort, current: 'xhigh', values: [] };

  it('finds an option by its category whatever its id', () => {
    expect(pickerOf([model, effort], ConfigCategory.Effort)?.id).toBe('reasoning_effort');
  });

  it('is absent when the agent does not advertise it', () => {
    expect(pickerOf([model], ConfigCategory.Effort)).toBeUndefined();
  });

  it('shows the name of the current value, or the value itself when unnamed', () => {
    expect(valueName(model)).toBe('Haiku');
    expect(valueName(effort)).toBe('xhigh');
  });

  it('shows a gateway model id as a plain short name', () => {
    const gateway = { ...model, current: 'default', values: [{ id: 'default', name: 'anthropic/claude-sonnet-5.6 (opus)', description: '' }] };

    expect(valueName(gateway)).toBe('Sonnet 5.6');
    expect(valueName({ ...gateway, values: [{ id: 'default', name: 'openai/gpt-5', description: '' }] })).toBe('gpt-5');
  });

  it('leaves a native variant name alone', () => {
    expect(valueName({ ...model, current: 'x', values: [{ id: 'x', name: 'Opus 4.6 (1M context)', description: '' }] })).toBe('Opus 4.6 (1M context)');
  });
});

describe('the default agent', () => {
  const agent = (id: AcpId, installed = true): AcpAgent => ({ id, label: id, installed, install: '', adapter: false });
  const chat = (id: string, agentId: AcpId, updatedAt: number) => ({ id, agent: agentId, slug: null, title: '', updatedAt, running: false });

  it('is the first detected one in the preference order', () => {
    const agents = [agent(AcpId.Gemini), agent(AcpId.Codex), agent(AcpId.Claude, false), agent(AcpId.OpenCode)];

    expect(defaultAgent(agents, [])).toBe(AcpId.Codex);
  });

  it('is the one used last when it is still detected', () => {
    const agents = [agent(AcpId.Claude), agent(AcpId.Codex), agent(AcpId.Gemini)];
    const chats = [chat('a', AcpId.Claude, 1), chat('b', AcpId.Gemini, 9)];

    expect(defaultAgent(agents, chats)).toBe(AcpId.Gemini);
  });

  it('skips a provider whose last start failed', () => {
    const agents = [{ ...agent(AcpId.Claude), failing: true }, agent(AcpId.Codex)];
    const chats = [chat('a', AcpId.Claude, 9)];

    expect(defaultAgent(agents, chats)).toBe(AcpId.Codex);
  });

  it('ignores a last used agent that is no longer installed', () => {
    const agents = [agent(AcpId.Claude), agent(AcpId.Codex, false)];

    expect(defaultAgent(agents, [chat('a', AcpId.Codex, 9)])).toBe(AcpId.Claude);
  });

  it('is none when nothing is detected', () => {
    expect(defaultAgent([agent(AcpId.Claude, false)], [])).toBeNull();
  });
});

describe('sending with no way to send', () => {
  it('says there is no agent on this computer', () => {
    expect(sendBlock({ agent: null, detected: 0, state: AiState.Idle })).toBe(SendBlock.NoAgent);
    expect(BLOCK_MESSAGES[SendBlock.NoAgent]).toBe('No coding agent found on this computer. Install one (Claude Code, Codex…) to chat');
  });

  it('asks to choose when agents exist but none is selected', () => {
    expect(sendBlock({ agent: null, detected: 2, state: AiState.Idle })).toBe(SendBlock.Choose);
  });

  it('lets a message go while the agent connects', () => {
    expect(sendBlock({ agent: 'claude', detected: 2, state: AiState.Starting })).toBeNull();
  });

  it('holds a message when the chosen agent is not connected at all', () => {
    expect(sendBlock({ agent: 'claude', detected: 2, state: AiState.Idle })).toBe(SendBlock.Connecting);
  });

  it('lets a ready agent send', () => {
    expect(sendBlock({ agent: 'claude', detected: 2, state: AiState.Ready })).toBeNull();
  });
});

describe('the usage ring', () => {
  const buyUrl = 'https://oh.test/app/settings/billing';

  it('has no number without credits or without a monthly allowance', () => {
    expect(creditsUsedPercent(null)).toBeNull();
    expect(creditsUsedPercent({ balance: 100, buyUrl, enabled: true })).toBeNull();
    expect(creditsUsedPercent({ balance: 100, buyUrl, enabled: false, monthly: 400 })).toBeNull();
  });

  it('is the share of the monthly allowance already spent, kept between 0 and 100', () => {
    expect(creditsUsedPercent({ balance: 300, buyUrl, enabled: true, monthly: 400 })).toBe(25);
    expect(creditsUsedPercent({ balance: 900, buyUrl, enabled: true, monthly: 400 })).toBe(0);
    expect(creditsUsedPercent({ balance: -20, buyUrl, enabled: true, monthly: 400 })).toBe(100);
  });
});

describe('the wait for a session after a send', () => {
  const asked = { kind: ItemKind.User as const, text: 'hi', context: null };

  it('is named while the agent starts with a message waiting', () => {
    expect(isStarting(AiState.Starting, [asked])).toBe(true);
  });

  it('stays quiet when the agent only warms up, or is already up', () => {
    expect(isStarting(AiState.Starting, [])).toBe(false);
    expect(isStarting(AiState.Starting, [asked, { kind: ItemKind.Agent, text: 'hello' }])).toBe(false);
    expect(isStarting(AiState.Ready, [asked])).toBe(false);
  });
});
