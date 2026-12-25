import { realpathSync } from 'node:fs';
import { sep } from 'node:path';

export const realFolder = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};

export function asOpened(folders: string[]): (path: string) => string {
  const linked = folders.map((opened) => ({ opened, real: realFolder(opened) })).filter(({ opened, real }) => opened !== real);

  return (path) => {
    const found = linked.find(({ real }) => path === real || path.startsWith(real + sep));

    return found ? found.opened + path.slice(found.real.length) : path;
  };
}
