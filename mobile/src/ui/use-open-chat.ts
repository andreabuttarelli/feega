import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useTransport } from '../transport/context';
import { seeChat } from './use-seen';

const NONE: string[] = [];

export function useOpenChat(id: string | null): void {
  const transport = useTransport();

  useEffect(() => {
    if (id === null) {
      return;
    }

    const tell = (focused: boolean) => transport.viewing(focused ? [id] : NONE, focused).catch(() => undefined);
    const see = () => transport.listThreads().then((threads) => threads.filter((thread) => thread.id === id).forEach((thread) => void seeChat(id, thread.updatedAt)), () => undefined);
    void tell(true);
    void see();
    const watching = AppState.addEventListener('change', (state) => void tell(state === 'active'));

    return () => {
      watching.remove();
      void tell(false);
      void see();
    };
  }, [transport, id]);
}
