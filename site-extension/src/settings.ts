export type Pairing = { repo: string; branch: string };

export type Settings = { target: string; key: string; pairings: Record<string, Pairing> };

export const DEFAULT_TARGET = 'https://oh.feega.app';
export const DEFAULT_BRANCH = 'main';
const STORAGE_KEY = 'feega-site-editor';

export async function loadSettings(): Promise<Settings> {
  const stored = (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY] ?? {};

  return { target: stored.target ?? DEFAULT_TARGET, key: stored.key ?? '', pairings: stored.pairings ?? {} };
}

export const saveSettings = (settings: Settings): Promise<void> => chrome.storage.local.set({ [STORAGE_KEY]: settings });
