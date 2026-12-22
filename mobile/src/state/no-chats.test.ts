import { describe, expect, it } from 'vitest';
import { NoChatsAction, noChats } from './no-chats';

describe('noChats', () => {
  it('connected: a button that starts a chat', () => {
    expect(noChats(true)).toEqual({ title: 'No chats yet', note: 'Start one and an agent answers here.', action: NoChatsAction.StartChat });
  });

  it('offline: a button that connects a computer', () => {
    expect(noChats(false)).toEqual({ title: 'No computer connected', note: 'Run Feega on your computer and your agents appear here.', action: NoChatsAction.ConnectComputer });
  });
});
