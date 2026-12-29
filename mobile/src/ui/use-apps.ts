import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { connectUrl, listApps, startConnect, type AppRow, type AppsList } from '../apps';
import { useApp } from '../app-state';

const message = (error: unknown): string => String((error as Error)?.message ?? error);

export function useApps() {
  const { api } = useApp();
  const [list, setList] = useState<AppsList | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await listApps(api()));
      setNote(null);
    } catch (error) {
      setNote(message(error));
    }
  }, [api]);

  useEffect(() => void load(), [load]);

  async function connect(app: AppRow) {
    const current = api();
    if (!current || !list?.canManage || app.connected) {
      return;
    }
    setBusy(app.slug);
    try {
      const url = connectUrl(await startConnect(current, app.slug));
      url && (await WebBrowser.openBrowserAsync(url));
      await load();
    } catch (error) {
      setNote(message(error));
    } finally {
      setBusy(null);
    }
  }

  return { list, note, busy, load, connect };
}
