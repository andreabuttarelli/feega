export enum NoChatsAction {
  StartChat = 'start-chat',
  OpenProject = 'open-project',
  ConnectComputer = 'connect-computer',
  TryAgain = 'try-again'
}

export type NoChats = { title: string; note: string; action: NoChatsAction };

export enum CloudHome {
  Off = 'off',
  Empty = 'empty',
  Ready = 'ready'
}

type Reach = { connected: boolean; online: boolean; cloud: CloudHome };

const NO_COMPUTER: NoChats = { title: 'No chats yet', note: 'Choose where Feega runs and your chats show up here.', action: NoChatsAction.ConnectComputer };
const UNREACHABLE: NoChats = { title: "Can't reach your computer", note: 'Turn it on and keep Feega open. Your chats show here when it is back.', action: NoChatsAction.TryAgain };
const NO_CHATS: NoChats = { title: 'No chats yet', note: 'Start one and your agent answers here.', action: NoChatsAction.StartChat };

const NO_PROJECT: NoChats = { title: 'No chats yet', note: 'Pick a project and your agent starts working on it.', action: NoChatsAction.OpenProject };

const WITH_CLOUD: Record<CloudHome, NoChats | null> = { [CloudHome.Off]: null, [CloudHome.Empty]: NO_PROJECT, [CloudHome.Ready]: NO_CHATS };

export const noChats = ({ connected, online, cloud }: Reach): NoChats => {
  if (online) {
    return NO_CHATS;
  }

  return WITH_CLOUD[cloud] ?? (connected ? UNREACHABLE : NO_COMPUTER);
};
