import { Directory, File, Paths } from 'expo-file-system';
import type { Files } from './vault';

const ROOT = 'chats';

const rootDir = () => new Directory(Paths.document, ROOT);

export function deviceFiles(computer: string): Files {
  const dir = () => new Directory(rootDir(), encodeURIComponent(computer));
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

export const clearDeviceFiles = async (): Promise<void> => void (rootDir().exists && rootDir().delete());
