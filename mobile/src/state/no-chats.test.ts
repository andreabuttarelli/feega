import { describe, expect, it } from 'vitest';
import { NoChatsAction, noChats } from './no-chats';

describe('noChats', () => {
  it('connected: a button that starts a chat', () => {
    expect(noChats({ connected: true, online: true })).toEqual({ title: 'No chats yet', note: 'Start one and an agent answers here.', action: NoChatsAction.StartChat });
  });

  it('offline: a button that connects a computer', () => {
    expect(noChats({ connected: false, online: false })).toEqual({ title: 'No computer connected', note: 'Run Feega on your computer and your agents appear here.', action: NoChatsAction.ConnectComputer });
  });

  it('paired but not reachable: says so and offers to try again, not to start a chat', () => {
    expect(noChats({ connected: true, online: false })).toEqual({ title: "Can't reach your computer", note: 'Turn it on and keep Feega open. Your chats show here when it is back.', action: NoChatsAction.TryAgain });
  });
});
