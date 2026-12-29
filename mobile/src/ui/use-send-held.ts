import { useEffect } from 'react';
import { useApp } from '../app-state';
import { rememberFirst } from '../state/first-message';
import { sendHeld } from '../state/held-first';
import { useTransport } from '../transport/context';
import { useHeld } from './use-held';

const DEFAULT_PROVIDER = 'claude';

export function useSendHeld(): void {
  const { linked } = useApp();
  const transport = useTransport();
  const held = useHeld();
  const online = linked.some((link) => link.online);

  useEffect(() => {
    if (!online) {
      return;
    }

    void sendHeld(async (project, message) => {
      const chat = await transport.start(message.text, { provider: DEFAULT_PROVIDER, ...message.target, project }, { mid: message.mid, context: null, files: [] });
      rememberFirst(chat, message.text, message.mid);

      return chat;
    });
  }, [online, transport, held]);
}
