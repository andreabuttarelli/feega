import { Directory, File, Paths } from 'expo-file-system';
import type { Files } from './vault';

export enum FilesRoot {
  Chats = 'chats',
  Outbox = 'outbox'
}

const rootDir = (root: FilesRoot) => new Directory(Paths.document, root);

export function deviceFiles(computer: string, root: FilesRoot = FilesRoot.Chats): Files {
  const dir = () => new Directory(rootDir(root), encodeURIComponent(computer));
  const at = (name: string) => new File(dir(), encodeURIComponent(name));

  return {
    read: async (name) => (at(name).exists ? at(name).bytes() : null),
    write: async (name, bytes) => {
      dir().create({ intermediates: true, idempotent: true });
      const file = at(name);
      file.create({ overwrite: true });
      await file.write(bytes);
    },
    remove: async (name) => void (at(name).exists && at(name).delete()),
    clear: async () => void (dir().exists && dir().delete())
  };
}

export const clearDeviceFiles = async (): Promise<void> => void (rootDir(FilesRoot.Chats).exists && rootDir(FilesRoot.Chats).delete());
