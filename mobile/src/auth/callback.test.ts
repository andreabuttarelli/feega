import { describe, expect, it } from 'vitest';
import { AUTH_REDIRECT, sessionFromCallback } from './callback';

describe('sessionFromCallback', () => {
  it('uses the feega:// scheme the desktop app already allows', () => {
    expect(AUTH_REDIRECT).toBe('feega://auth/callback');
  });

  it('reads tokens from the url fragment', () => {
    expect(sessionFromCallback('feega://auth/callback#access_token=a&refresh_token=r&token_type=bearer')).toEqual({ kind: 'tokens', accessToken: 'a', refreshToken: 'r' });
  });

  it('reads a PKCE code from the query', () => {
    expect(sessionFromCallback('feega://auth/callback?code=abc')).toEqual({ kind: 'code', code: 'abc' });
  });

  it('reports the provider error', () => {
    expect(sessionFromCallback('feega://auth/callback?error=access_denied&error_description=Nope')).toEqual({ kind: 'error', message: 'Nope' });
  });

  it('refuses anything else', () => {
    expect(sessionFromCallback('feega://auth/callback')).toEqual({ kind: 'error', message: 'The sign-in link had no session.' });
    expect(sessionFromCallback('not a url')).toEqual({ kind: 'error', message: 'The sign-in link had no session.' });
  });
});
