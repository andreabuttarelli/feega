import { env } from '$env/dynamic/private';
import { appleKeyFrom, revokeApple, RevokeResult } from './apple-revoke';

const LOG_LINE: Partial<Record<RevokeResult, string>> = {
  [RevokeResult.NoKey]: 'account deletion: Apple sign-in not revoked, no Apple key is set',
  [RevokeResult.Failed]: 'account deletion: Apple sign-in could not be revoked'
};

export async function revokeAppleSignIn(code: string | null): Promise<void> {
  const result = await revokeApple({ code, key: appleKeyFrom(env), send: fetch });
  const line = LOG_LINE[result];
  if (line && code) {
    console.warn(line);
  }
}
