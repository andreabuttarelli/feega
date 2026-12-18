import { describe, expect, it } from 'vitest';
import { AiState, ToView } from '../messages';
import { AgentEventKind } from '../host/ai/agent-session';
import { ai, aiHeard, chatState, claimNext, forget } from './ai-state.svelte';

const text = (chat: string, value: string) => ({ kind: ToView.AiEvent, chat, event: { kind: AgentEventKind.Text, text: value } }) as never;

const snapshot = (chat: string) => ({ kind: ToView.AiChat, chat, agent: 'opencode', state: AiState.Ready, items: [], modes: [], mode: null, configs: [] }) as never;

describe('per-chat stores', () => {
  it('gives the next snapshot to the column that claimed it, not to the others', () => {
    const left = chatState();
    const right = chatState();

    claimNext(left);
    aiHeard(snapshot('chat-1'));
    claimNext(right);
    aiHeard(snapshot('chat-2'));

    expect(left.chat).toBe('chat-1');
    expect(right.chat).toBe('chat-2');
    forget(left);
    forget(right);
  });

  it('keeps the context usage of each chat apart', () => {
    const left = chatState();
    const right = chatState();
    claimNext(left);
    aiHeard(snapshot('chat-1'));
    claimNext(right);
    aiHeard(snapshot('chat-2'));

    aiHeard({ kind: ToView.AiEvent, chat: 'chat-1', event: { kind: AgentEventKind.Usage, used: 10, size: 100 } } as never);

    expect(left.usage).toEqual({ used: 10, size: 100 });
    expect(right.usage).toBeNull();
    forget(left);
    forget(right);
  });

  it('streams events into the store of their chat only', () => {
    const left = chatState();
    const right = chatState();
    claimNext(left);
    aiHeard(snapshot('chat-1'));
    claimNext(right);
    aiHeard(snapshot('chat-2'));

    aiHeard(text('chat-1', 'alpha'));
    aiHeard(text('chat-2', 'beta'));

    expect(JSON.stringify(left.items)).toContain('alpha');
    expect(JSON.stringify(left.items)).not.toContain('beta');
    expect(JSON.stringify(right.items)).toContain('beta');
    expect(JSON.stringify(right.items)).not.toContain('alpha');
    forget(left);
    forget(right);
  });

  it('stops feeding a store that was forgotten', () => {
    const column = chatState();
    claimNext(column);
    aiHeard(snapshot('chat-9'));
    forget(column);

    aiHeard(text('chat-9', 'late'));

    expect(JSON.stringify(column.items)).not.toContain('late');
    expect(ai.chat).not.toBe('chat-9x');
  });
});

describe('the model of a chat', () => {
  it('drops the configs of the old agent when the chat moves to another', () => {
    const column = chatState();
    claimNext(column);
    aiHeard({ kind: ToView.AiChat, chat: 'chat-7', agent: 'claude', state: AiState.Ready, items: [], modes: [], mode: null, configs: [{ id: 'model', name: 'Model', category: 'model', current: 'sonnet', values: [{ id: 'sonnet', name: 'Sonnet' }] }] } as never);

    aiHeard({ kind: ToView.AiState, chat: 'chat-7', agent: 'codex', state: AiState.Ready } as never);

    expect(column.configs).toEqual([]);
    forget(column);
  });
});
