import { describe, expect, it } from 'vitest';
import { AiState, ToView } from '../messages';
import { ai, aiHeard, chatState, claim, forget } from './ai-state.svelte';

const snapshot = (chat: string, request?: string) => ({ kind: ToView.AiChat, chat, request, agent: 'opencode', state: AiState.Ready, items: [], modes: [], mode: null, configs: [] }) as never;

describe('chat opens carry a request id', () => {
  it('a reply lands in the store that asked, even when replies arrive in the other order', () => {
    const first = chatState();
    const second = chatState();
    const one = claim(first);
    const two = claim(second);

    aiHeard(snapshot('chat-2', two));
    aiHeard(snapshot('chat-1', one));

    expect(first.chat).toBe('chat-1');
    expect(second.chat).toBe('chat-2');
    forget(first);
    forget(second);
  });

  it('a snapshot with no request goes to the store that already shows that chat', () => {
    const column = chatState();
    aiHeard(snapshot('chat-5', claim(column)));
    const before = ai.chat;

    aiHeard({ ...(snapshot('chat-5') as object), state: AiState.Busy } as never);

    expect(column.state).toBe(AiState.Busy);
    expect(ai.chat).toBe(before);
    forget(column);
  });

  it('a snapshot of a chat no column shows still feeds the main chat', () => {
    const column = chatState();
    aiHeard(snapshot('chat-7', claim(column)));

    aiHeard(snapshot('chat-8'));

    expect(ai.chat).toBe('chat-8');
    expect(column.chat).toBe('chat-7');
    forget(column);
  });

  it('a request answers once', () => {
    const column = chatState();
    const request = claim(column);
    aiHeard(snapshot('chat-1', request));

    aiHeard(snapshot('chat-9', request));

    expect(column.chat).toBe('chat-1');
    forget(column);
  });

  it('a snapshot answering a request another client made leaves the chat on screen alone', () => {
    aiHeard(snapshot('chat-on-screen'));
    const column = chatState();

    aiHeard(snapshot('chat-phone', 'phone-1'));

    expect(ai.chat).toBe('chat-on-screen');
    expect(column.chat).toBeNull();
    forget(column);
  });
});
