import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { KnownWho } from '../state/known-who';
import { whoOf, type Who } from '../state/who';
import type { Thread } from '../transport/types';
import { useRoster } from './use-crew';

const WHO_KEY = 'feega.who';

const store = {
  read: (): Promise<string | null> => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.getItem(WHO_KEY) ?? null) : SecureStore.getItemAsync(WHO_KEY)),
  write: (text: string): Promise<void> => (Platform.OS === 'web' ? Promise.resolve(void globalThis.localStorage?.setItem(WHO_KEY, text)) : SecureStore.setItemAsync(WHO_KEY, text))
};

const known = new KnownWho(store);
const loaded = known.load();

export function useWho(id: string, thread: Pick<Thread, 'agent' | 'slug' | 'persona' | 'name'> | null): Who | null {
  const { roster, ready } = useRoster();
  const [, loadedNow] = useState(false);

  useEffect(() => {
    loaded.then(() => loadedNow(true));
  }, []);

  useEffect(() => {
    thread && ready && known.remember(id, whoOf(thread, roster));
  }, [id, thread, roster, ready]);

  if (thread && ready) {
    return whoOf(thread, roster);
  }

  return known.of(id);
}
