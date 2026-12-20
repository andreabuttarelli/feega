export const AUTH_REDIRECT = 'feega://auth/callback';

export type CallbackResult = { kind: 'tokens'; accessToken: string; refreshToken: string } | { kind: 'code'; code: string } | { kind: 'error'; message: string };

const NO_SESSION = 'The sign-in link had no session.';
const fail = (message: string): CallbackResult => ({ kind: 'error', message });

export function sessionFromCallback(link: string): CallbackResult {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return fail(NO_SESSION);
  }

  const fragment = new URLSearchParams(url.hash.slice(1));
  const failure = url.searchParams.get('error') ?? fragment.get('error');
  if (failure) {
    return fail(url.searchParams.get('error_description') ?? fragment.get('error_description') ?? failure);
  }

  const accessToken = fragment.get('access_token');
  const refreshToken = fragment.get('refresh_token');
  if (accessToken && refreshToken) {
    return { kind: 'tokens', accessToken, refreshToken };
  }

  const code = url.searchParams.get('code');

  return code ? { kind: 'code', code } : fail(NO_SESSION);
}
