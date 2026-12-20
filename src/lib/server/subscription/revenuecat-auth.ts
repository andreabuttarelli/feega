import { safeSecretEqual } from '$lib/server/secret-compare';

export function revenueCatAuthorized(request: Request, secret: string | undefined): boolean {
  return !!secret && safeSecretEqual(request.headers.get('authorization'), `Bearer ${secret}`);
}
