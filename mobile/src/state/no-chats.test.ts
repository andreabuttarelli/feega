import { describe, expect, it } from 'vitest';
import { NoChatsAction, noChats } from './no-chats';

describe('noChats', () => {
  it('connected: a button that starts a chat', () => {
    expect(noChats({ connected: true, online: true })).toEqual({ title: 'No chats yet', note: 'Start one and an agent answers here.', action: NoChatsAction.StartChat });
  });

  it('nothing connected: a button that opens the start', () => {
    expect(noChats({ connected: false, online: false })).toEqual({ title: 'No chats yet', note: 'Choose where Feega runs and your agents show up here.', action: NoChatsAction.ConnectComputer });
  });

  it('paired but not reachable: says so and offers to try again, not to start a chat', () => {
    expect(noChats({ connected: true, online: false })).toEqual({ title: "Can't reach your computer", note: 'Turn it on and keep Feega open. Your chats show here when it is back.', action: NoChatsAction.TryAgain });
  });
});
