import { describe, expect, it } from 'vitest';
import { AiState, ToView, type ViewMessage } from '../messages';
import { aiHeard, chatState, claim, hold, release } from './ai-state.svelte';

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
});
