import { describe, expect, it } from 'vitest';
import { AgentEventKind } from '../host/ai/agent-session';
import { AiState, ToView, type ViewMessage } from '../messages';
import { ai, aiHeard, chatState, claim, hold, release } from './ai-state.svelte';

const snapshot = (chat: string, request: string) => ({ kind: ToView.AiChat, chat, request, state: AiState.Ready, items: [], modes: [], mode: null, configs: [] }) as unknown as ViewMessage;

describe('a chat that holds its messages', () => {
  it('takes only the chat its messages went to', () => {
    const store = chatState();
    const went: string[] = [];
    const other = claim(store);
    const own = claim(store, (chat) => went.push(chat));
    hold(store);

    aiHeard(snapshot('empty', other));
    expect(store.chat).toBeNull();

    aiHeard(snapshot('moved', own));
    expect(store.chat).toBe('moved');
    expect(went).toEqual(['moved']);
    release(store);
  });

  it('keeps the chat its messages went to when a start asked earlier answers later', () => {
    const store = chatState();
    const late = claim(store);
    const own = claim(store, () => release(store));
    hold(store);

    aiHeard(snapshot('moved', own));
    aiHeard(snapshot('empty', late));

    expect(store.chat).toBe('moved');
  });

  it('hears each event once when the message came from the only chat of the phone', () => {
    aiHeard(snapshot('phone', claim(ai)));
    aiHeard({ kind: ToView.AiEvent, chat: 'phone', event: { kind: AgentEventKind.Text, text: 'hello' } } as unknown as ViewMessage);

    expect(ai.items).toMatchObject([{ text: 'hello' }]);
  });
});
