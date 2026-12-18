import { blockedSharePath } from './file-path';
import type { VisitorRole } from './frame';
import { canEdit } from './visitor';

const HTTP_FORBIDDEN = 403;
const HTTP_METHOD_NOT_ALLOWED = 405;
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const IMAGE_PATH = '/_next/image';
const IMAGE_SOURCE = 'url';
const LOCAL_SOURCE = /^\/(?!\/)/;
const NOT_SHARED = 'that file is not part of the shared app';

export type Refusal = { status: number; message: string };

export function refusalOf(method: string, url: URL, role: VisitorRole): Refusal | null {
  if (blockedSharePath(url.pathname)) {
    return { status: HTTP_FORBIDDEN, message: NOT_SHARED };
  }

  const remoteImage = url.pathname.toLowerCase() === IMAGE_PATH && !LOCAL_SOURCE.test(url.searchParams.get(IMAGE_SOURCE) ?? '');
  if (remoteImage) {
    return { status: HTTP_FORBIDDEN, message: 'remote images are not shared' };
  }

  return canEdit(role) || READ_METHODS.has(method.toUpperCase()) ? null : { status: HTTP_METHOD_NOT_ALLOWED, message: 'viewers can look but not change the app' };
}
