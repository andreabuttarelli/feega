import { readdir } from 'node:fs/promises';

export enum FolderAccess {
  Open = 'open',
  Denied = 'denied'
}

export enum Asker {
  Feega = 'Feega',
  Terminal = 'your terminal'
}

export const askingLine = (who: Asker) => `Waiting for macOS to open this folder. If it asks to let ${who} in, answer its window, which may be behind this one.`;
export const deniedLine = (who: Asker) => `macOS does not let ${who} open this folder. Allow it in System Settings > Privacy & Security > Files and Folders, then try again.`;

export type FolderDoor = (dir: string, asking: () => void) => Promise<FolderAccess>;

const ASKING_AFTER_MS = 700;
const REFUSED_BY_MACOS = 'EPERM';

export const folderDoor =
  (list: (dir: string) => Promise<unknown>, askingAfterMs: number = ASKING_AFTER_MS): FolderDoor =>
  async (dir, asking) => {
    const slow = setTimeout(asking, askingAfterMs);
    try {
      await list(dir);

      return FolderAccess.Open;
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === REFUSED_BY_MACOS ? FolderAccess.Denied : FolderAccess.Open;
    } finally {
      clearTimeout(slow);
    }
  };

const openAtOnce: FolderDoor = async () => FolderAccess.Open;

export const folderAccess: FolderDoor = process.platform === 'darwin' ? folderDoor(readdir) : openAtOnce;
