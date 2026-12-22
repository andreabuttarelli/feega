import { useEffect } from 'react';
import { useTransport } from '../transport/context';
import { seeChat } from './use-seen';

export function useOpenChat(id: string | null): void {
  const transport = useTransport();

  useEffect(() => {
    if (id === null) {
      return;
    }

    const see = () => transport.listThreads().then((threads) => threads.filter((thread) => thread.id === id).forEach((thread) => void seeChat(id, thread.updatedAt)), () => undefined);
    void see();

    return () => void see();
  }, [transport, id]);
}
