export enum NoChatsAction {
  StartChat = 'start-chat',
  ConnectComputer = 'connect-computer',
  TryAgain = 'try-again'
}

export type NoChats = { title: string; note: string; action: NoChatsAction };

type Reach = { connected: boolean; online: boolean };

const NO_COMPUTER: NoChats = { title: 'No computer connected', note: 'Run Feega on your computer and your agents appear here.', action: NoChatsAction.ConnectComputer };
const UNREACHABLE: NoChats = { title: "Can't reach your computer", note: 'Turn it on and keep Feega open. Your chats show here when it is back.', action: NoChatsAction.TryAgain };
const NO_CHATS: NoChats = { title: 'No chats yet', note: 'Start one and an agent answers here.', action: NoChatsAction.StartChat };

export const noChats = ({ connected, online }: Reach): NoChats => (!connected ? NO_COMPUTER : online ? NO_CHATS : UNREACHABLE);
