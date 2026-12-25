import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { blockedSharePath } from '../../../../packages/share-protocol/src/file-path';

const FS_MARK = '/@fs';
export enum Platform {
  Windows = 'win32',
  Unix = 'posix',
}

const SERVED_DIRS = ['', 'public', 'static'];

function nearestReal(file: string): string {
  try {
    return realpathSync(file);
  } catch {
    const parent = dirname(file);

    return parent === file ? file : nearestReal(parent);
  }
}

function fsPathOf(pathname: string): string | null {
  let current = pathname;
  for (let pass = 0; pass < 2; pass++) {
    try {
      const next = decodeURIComponent(current);
      if (next === current) {
        break;
      }
      current = next;
    } catch {
      return null;
    }
  }
  if (!current.toLowerCase().startsWith(`${FS_MARK}/`)) {
    return null;
  }
  const absolute = current.slice(FS_MARK.length);
  const drive = /^\/([A-Za-z]:[\\/].*)$/.exec(absolute);

  return drive ? drive[1] : absolute;
}

const folded = (path: string, platform: Platform) => (platform === Platform.Windows ? path.toLowerCase() : path);

const HOST_PLATFORM = process.platform === 'win32' ? Platform.Windows : Platform.Unix;

function insideRoot(root: string, file: string, platform: Platform): boolean {
  try {
    const base = realpathSync(root);
    const target = nearestReal(file);

    return folded(target, platform) === folded(base, platform) || folded(target, platform).startsWith(folded(base + sep, platform));
  } catch {
    return false;
  }
}

function servedInside(root: string, pathname: string, platform: Platform): boolean {
  const served = SERVED_DIRS.map((dir) => join(root, dir, decodeURIComponent(pathname))).filter((file) => existsSync(file));

  return served.every((file) => insideRoot(root, file, platform));
}

export function sharePathAllowed(requestPath: string, root: string | undefined, platform: Platform = HOST_PLATFORM): boolean {
  const pathname = requestPath.split('?')[0].split('#')[0];
  if (blockedSharePath(pathname)) {
    return false;
  }
  const file = fsPathOf(pathname);
  if (file !== null) {
    return root !== undefined && insideRoot(root, file, platform);
  }

  return root === undefined || servedInside(root, pathname, platform);
}
