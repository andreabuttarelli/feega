import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { fullNameOf } from './apple-name';
import { supabase } from './supabase';

const NO_TOKEN = 'Apple sent no identity token.';
const NONCE_BYTES = 16;
const CANCELED = 'ERR_REQUEST_CANCELED';

export const appleAvailable = (): Promise<boolean> => AppleAuthentication.isAvailableAsync();

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export async function signInWithApple(): Promise<string | null> {
  const raw = toHex(Crypto.getRandomBytes(NONCE_BYTES));
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashed
    });
  } catch (error) {
    return (error as { code?: string }).code === CANCELED ? null : (error as Error).message;
  }

  if (!credential.identityToken) {
    return NO_TOKEN;
  }

  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce: raw });
  if (error) {
    return error.message;
  }

  const name = fullNameOf(credential.fullName);
  name && (await supabase.auth.updateUser({ data: { full_name: name } }));

  return null;
}

export async function appleCodeNow(): Promise<string | null> {
  try {
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [] });

    return credential.authorizationCode;
  } catch {
    return null;
  }
}

export const signedInWithApple = (user: { app_metadata?: { providers?: string[] } } | undefined): boolean => user?.app_metadata?.providers?.includes('apple') ?? false;
