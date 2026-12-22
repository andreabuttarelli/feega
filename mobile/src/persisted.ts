import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const persisted = {
  get: (key: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.getItem(key) ?? null) : SecureStore.getItemAsync(key)),
  set: (key: string, value: string) => (Platform.OS === 'web' ? Promise.resolve(void globalThis.localStorage?.setItem(key, value)) : SecureStore.setItemAsync(key, value)),
  remove: (key: string) => (Platform.OS === 'web' ? Promise.resolve(void globalThis.localStorage?.removeItem(key)) : SecureStore.deleteItemAsync(key))
};
