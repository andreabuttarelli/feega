import { phoneQrOn } from '../../packages/share-protocol/src/phone-link';

export const PRODUCTION_API = 'https://oh.feega.app';

export const apiBaseOf = (raw: string | undefined): string => raw?.trim().replace(/\/+$/, '') || PRODUCTION_API;

export const UNCONFIGURED_SUPABASE_URL = 'https://unconfigured.invalid';

export type SupabaseSetup = { url: string; key: string; configured: boolean };

export function supabaseOf(url: string | undefined, key: string | undefined): SupabaseSetup {
  const given = { url: url?.trim(), key: key?.trim() };

  if (!given.url || !given.key) {
    return { url: UNCONFIGURED_SUPABASE_URL, key: 'unconfigured', configured: false };
  }

  return { url: given.url, key: given.key, configured: true };
}

export const SUPABASE = supabaseOf(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

export const API_BASE = apiBaseOf(process.env.EXPO_PUBLIC_API_URL);

export const PHONE_QR = phoneQrOn(process.env.EXPO_PUBLIC_FEEGA_PHONE_QR);
