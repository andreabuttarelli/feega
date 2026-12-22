import { router } from 'expo-router';
import { useApp } from '../app-state';
import { NoChatsAction, noChats } from '../state/no-chats';
import { EmptyState } from './kit/States';

const ACTION: Record<NoChatsAction, { label: string; route: '/thread/new' | '/connect' }> = {
  [NoChatsAction.StartChat]: { label: 'Start a chat', route: '/thread/new' },
  [NoChatsAction.ConnectComputer]: { label: 'Connect a computer', route: '/connect' }
};

export function ConnectPrompt() {
  const { connected } = useApp();
  const { title, note, action } = noChats(connected);

  return <EmptyState title={title} note={note} action={{ label: ACTION[action].label, onPress: () => router.push(ACTION[action].route) }} />;
}
