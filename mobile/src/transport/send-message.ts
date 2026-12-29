import type { Attach } from './types';

export const sendMessage = (chat: string, text: string, attach?: Attach) => ({
  kind: 'ai-send',
  text,
  context: attach?.context ?? null,
  images: attach?.pictures ?? [],
  chat,
  ...(attach?.mid && { mid: attach.mid }),
  ...(attach?.files.length && { files: attach.files })
});
