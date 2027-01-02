import { Computer, type Sought } from '../transport/auto-connect';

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

type Reach = { connected: boolean; online: boolean; cloud: CloudHome; computer: Sought; late?: boolean };

export const PAUSE_BEFORE_MS = 300;
export const LOADING_LIMIT_MS = 12_000;

export enum HomeShows {
  Nothing = 'nothing',
  Loading = 'loading',
  Told = 'told'
}

type Loading = { signedIn: boolean; settled: boolean; listed: boolean; online: boolean; computer: Sought };

export const isLoading = ({ signedIn, settled, listed, online, computer }: Loading): boolean => {
  if (!signedIn) {
    return false;
  }

  return online ? !listed : !settled || computer.state === Computer.Looking;
};

export const loadingLine = (online: boolean): string => (online ? 'Loading your chats' : 'Looking for your computer');

export const homeShows = (loading: boolean, waitedMs: number): HomeShows => {
  if (!loading || waitedMs >= LOADING_LIMIT_MS) {
    return HomeShows.Told;
  }

  return waitedMs < PAUSE_BEFORE_MS ? HomeShows.Nothing : HomeShows.Loading;
};

type Missing = { note: (name: string) => string; line: (name: string) => string };

const MISSING: Record<Computer, Missing | null> = {
  [Computer.Looking]: { note: () => 'Looking for your computer.', line: () => 'Looking for your computer' },
  [Computer.Off]: { note: (name) => `${name} is off. Turn it on and keep Feega open.`, line: (name) => `${name} is off` },
  [Computer.Silent]: { note: (name) => `${name} is on but did not answer. Update Feega on it, then try again.`, line: (name) => `${name} did not answer. Update Feega on it` },
  [Computer.Unlisted]: { note: () => 'Could not check for your computer. Check your connection.', line: () => 'Could not check for your computer' },
  [Computer.Found]: null,
  [Computer.None]: null
};

export const missingLine = ({ state, name }: Sought, online: boolean): string => (online ? '' : (MISSING[state]?.line(name) ?? ''));

const NO_COMPUTER: NoChats = { title: 'No chats yet', note: 'Choose where Feega runs and your chats show up here.', action: NoChatsAction.ConnectComputer };
const UNREACHABLE: NoChats = { title: "Can't reach your computer", note: 'Turn it on and keep Feega open. Your chats show here when it is back.', action: NoChatsAction.TryAgain };
const SILENT: NoChats = { title: UNREACHABLE.title, note: 'Your computer did not answer. Update Feega on it, then try again.', action: NoChatsAction.TryAgain };
const NO_CHATS: NoChats = { title: 'No chats yet', note: 'Start one and your agent answers here.', action: NoChatsAction.StartChat };

const NO_PROJECT: NoChats = { title: 'No chats yet', note: 'Pick a project and your agent starts working on it.', action: NoChatsAction.OpenProject };

const WITH_CLOUD: Record<CloudHome, NoChats | null> = { [CloudHome.Off]: null, [CloudHome.Empty]: NO_PROJECT, [CloudHome.Ready]: NO_CHATS };

export const noChats = ({ connected, online, cloud, computer, late }: Reach): NoChats => {
  if (late) {
    return SILENT;
  }

  if (online) {
    return NO_CHATS;
  }

  const missing = MISSING[computer.state];
  if (missing) {
    return { title: UNREACHABLE.title, note: [missing.note(computer.name), computer.why].filter(Boolean).join(' '), action: NoChatsAction.TryAgain };
  }

  if (connected) {
    return UNREACHABLE;
  }

  return WITH_CLOUD[cloud] ?? NO_COMPUTER;
};
