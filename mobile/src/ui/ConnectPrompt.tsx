import { router } from 'expo-router';
import { useApp } from '../app-state';
import { NoChatsAction, noChats } from '../state/no-chats';
import { EmptyState } from './kit/States';

const LABEL: Record<NoChatsAction, string> = {
  [NoChatsAction.StartChat]: 'Start a chat',
  [NoChatsAction.ConnectComputer]: 'Connect a computer',
  [NoChatsAction.TryAgain]: 'Try again'
};

export function ConnectPrompt() {
  const { connected, linked, reconnect } = useApp();
  const { title, note, action } = noChats({ connected, online: linked.some((link) => link.online) });
  const RUN: Record<NoChatsAction, () => void> = {
    [NoChatsAction.StartChat]: () => router.push('/thread/new'),
    [NoChatsAction.ConnectComputer]: () => router.push('/connect'),
    [NoChatsAction.TryAgain]: reconnect
  };

  return <EmptyState title={title} note={note} action={{ label: LABEL[action], onPress: RUN[action] }} />;
}
