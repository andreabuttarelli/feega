import { Directory, File, Paths } from 'expo-file-system';
import type { KeptChats } from './desk-relay';

const DIR_NAME = 'panel-chats';

const dirOf = (computer: string) => new Directory(Paths.cache, DIR_NAME, encodeURIComponent(computer));

export function keptChats(computer: string): KeptChats {
  const fileOf = (chat: string) => new File(dirOf(computer), encodeURIComponent(chat));

  return {
    read: (chat) => (fileOf(chat).exists ? fileOf(chat).textSync() : null),
    write: (chat, text) => {
      dirOf(computer).create({ intermediates: true, idempotent: true });
      fileOf(chat).write(text);
    }
  };
}
