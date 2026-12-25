import { safeStorage, shell } from 'electron';
import { sharedAccount } from './account-session';

export const accountStore = (userData: string, home?: string) =>
  sharedAccount(userData, { openBrowser: (url) => shell.openExternal(url), decrypt: (data) => safeStorage.decryptString(data) }, home);
