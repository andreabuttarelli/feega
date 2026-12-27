import { describe, expect, it } from 'vitest';
import { AiState, ToView } from '../messages';
import { AgentEventKind } from '../host/ai/agent-session';
import { AcpId } from '../host/ai/acp-agents';
import { ai, aiHeard, aiRun, RunMode } from './ai-state.svelte';

describe('asking about the selected element', () => {
  it('only fills the composer when asked to draft', () => {
    ai.sending = false;
    aiRun('make it bigger', [], 'ctx', ai, RunMode.Draft);

    expect(ai.draft).toBe('make it bigger');
    expect(ai.sending).toBe(false);
  });

  it('asks the composer to send what was typed beside the page', () => {
    ai.sending = false;
    aiRun('make it bigger', [], 'ctx', ai, RunMode.Send);

    expect(ai.sending).toBe(true);
  });
});

describe('configsHeard tracking', () => {
  it('starts false, marks true on an empty config event for the active agent, ignores stale agents, and resets on agent switch', () => {
    Object.assign(ai, { agent: AcpId.Grok, chat: 'c1', configs: [], configsHeard: false });

    aiHeard({ kind: ToView.AiEvent, chat: 'c1', agent: AcpId.Claude, event: { kind: AgentEventKind.Config, options: [] } });
    expect(ai.configsHeard).toBe(false);

    aiHeard({ kind: ToView.AiEvent, chat: 'c1', agent: AcpId.Grok, event: { kind: AgentEventKind.Config, options: [] } });
    expect(ai.configsHeard).toBe(true);

    aiHeard({ kind: ToView.AiState, chat: 'c1', agent: AcpId.Cursor, state: AiState.Ready });
    expect(ai.configsHeard).toBe(false);
  });
});
