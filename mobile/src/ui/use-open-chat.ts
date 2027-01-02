import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { phonePush } from '../notify/phone-push';
import { hostChatId } from '../notify/viewing-reporter';
import { ONE_CHAT } from '../state/one-chat';
import { useTransport } from '../transport/context';
import { book, useLeg } from '../transport/trail-book';
import { modeOf } from '../transport/trail-leg';
import { seeChat } from './use-seen';

export function useOpenChat(id: string | null): void {
  const transport = useTransport();
  const leg = useLeg(id ?? '');
  const viewing = hostChatId(book, id, modeOf(ONE_CHAT));

  useEffect(() => {
    if (id === null) {
      return;
    }

    const see = () => transport.listThreads().then((threads) => threads.filter((thread) => thread.id === id).forEach((thread) => void seeChat(id, thread.updatedAt)), () => undefined);
    void see();

    return () => void see();
  }, [transport, id]);

  useFocusEffect(
    useCallback(() => {
      if (viewing === null) {
        return;
      }

      phonePush.viewChat(viewing);

      return () => {
        phonePush.closeChat(viewing);
      };
    }, [viewing, leg.chat])
  );
}
