export enum NoChatsAction {
  StartChat = 'start-chat',
  ConnectComputer = 'connect-computer'
}

export type NoChats = { title: string; note: string; action: NoChatsAction };

export const noChats = (connected: boolean): NoChats =>
  connected
    ? { title: 'No chats yet', note: 'Start one and an agent answers here.', action: NoChatsAction.StartChat }
    : { title: 'No computer connected', note: 'Run Feega on your computer and your agents appear here.', action: NoChatsAction.ConnectComputer };
