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
  const online = linked.filter((link) => link.online).map((link) => link.id).join();

  useEffect(() => {
    if (!online) {
      return;
    }

    void sendHeld(async (project, message) => {
      const chat = await transport.start(message.text, { provider: DEFAULT_PROVIDER, ...message.target, project, ...(message.computer && { computer: message.computer }) }, { mid: message.mid, context: null, files: [], ...(message.pictures?.length && { pictures: message.pictures }) });
      rememberFirst(chat, message.text, message.mid);

      return chat;
    });
  }, [online, transport, held]);
}
