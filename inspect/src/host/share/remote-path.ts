import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { blockedSharePath } from '../../../../packages/share-protocol/src/file-path';

const FS_MARK = '/@fs';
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

const folded = (path: string) => (process.platform === 'win32' ? path.toLowerCase() : path);

function insideRoot(root: string, file: string): boolean {
  try {
    const base = realpathSync(root);
    const target = nearestReal(file);

    return folded(target) === folded(base) || folded(target).startsWith(folded(base + sep));
  } catch {
    return false;
  }
}

function servedInside(root: string, pathname: string): boolean {
  const served = SERVED_DIRS.map((dir) => join(root, dir, decodeURIComponent(pathname))).filter((file) => existsSync(file));

  return served.every((file) => insideRoot(root, file));
}

export function sharePathAllowed(requestPath: string, root: string | undefined): boolean {
  const pathname = requestPath.split('?')[0].split('#')[0];
  if (blockedSharePath(pathname)) {
    return false;
  }
  const file = fsPathOf(pathname);
  if (file !== null) {
    return root !== undefined && insideRoot(root, file);
  }

  return root === undefined || servedInside(root, pathname);
}
