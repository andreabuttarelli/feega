import { createClient, type Session } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { SUPABASE } from '../config';
import { chunkedStorage } from './secure-chunks';
import { storedSession } from './opening';

const secure = chunkedStorage({
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value),
  remove: (key) => SecureStore.deleteItemAsync(key)
});

const webStorage = {
  getItem: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
  setItem: async (key: string, value: string) => void globalThis.localStorage?.setItem(key, value),
  removeItem: async (key: string) => void globalThis.localStorage?.removeItem(key)
};

const storage = Platform.OS === 'web' ? webStorage : secure;

const storageKey = `sb-${new URL(SUPABASE.url).hostname.split('.')[0]}-auth-token`;

export const savedSession = (): Promise<Session | null> => storedSession<Session>(storage, storageKey);

export const supabase = createClient(SUPABASE.url, SUPABASE.key, {
  auth: {
    storage,
    storageKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce'
  }
});
