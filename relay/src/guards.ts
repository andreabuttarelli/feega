import { Access, protectedPath } from '../../packages/share-protocol/src/file-path';
import type { VisitorRole } from '../../packages/share-protocol/src/frame';
import { canEdit } from '../../packages/share-protocol/src/visitor';

const HTTP_FORBIDDEN = 403;
const HTTP_METHOD_NOT_ALLOWED = 405;
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const IMAGE_PATH = '/_next/image';
const IMAGE_SOURCE = 'url';
const LOCAL_SOURCE = /^\/(?!\/)/;
const LAUNCHERS = ['/__open-in-editor', '/__nextjs_launch-editor', '/__open-stack-frame-in-editor'];
const FS_PREFIX = /^\/(@fs\/)?/;

export type Refusal = { status: number; message: string };

type PathRule = { refuses: (path: string, url: URL) => boolean; message: string };

const PATH_RULES: readonly PathRule[] = [
  { refuses: (path) => LAUNCHERS.some((launcher) => path.startsWith(launcher)), message: 'opening files on the host is not shared' },
  { refuses: (path, url) => path === IMAGE_PATH && !LOCAL_SOURCE.test(url.searchParams.get(IMAGE_SOURCE) ?? ''), message: 'remote images are not shared' },
  { refuses: (path) => protectedPath(path.replace(FS_PREFIX, ''), Access.Read), message: 'secret files are not shared' }
];

function decodedPath(url: URL): string | null {
  try {
    return decodeURIComponent(url.pathname).toLowerCase();
  } catch {
    return null;
  }
}

export function refusalOf(method: string, url: URL, role: VisitorRole): Refusal | null {
  const path = decodedPath(url);
  if (path === null) {
    return { status: HTTP_FORBIDDEN, message: 'the path is not valid' };
  }

  const rule = PATH_RULES.find((each) => each.refuses(path, url));
  if (rule) {
    return { status: HTTP_FORBIDDEN, message: rule.message };
  }

  return canEdit(role) || READ_METHODS.has(method.toUpperCase()) ? null : { status: HTTP_METHOD_NOT_ALLOWED, message: 'viewers can look but not change the app' };
}
