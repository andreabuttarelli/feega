import { useEffect, useState } from 'react';
import { useApp } from '../app-state';
import { persisted } from '../persisted';
import { lastUsedFirst } from '../transport/machines';
import { listHosts, type Host } from '../transport/relay';
import { LAST_HOST_KEY } from './use-attach';

const POLL_MS = 5000;

export enum Refresh {
  Once = 'once',
  Live = 'live'
}

export function useMachines(refresh = Refresh.Once): Host[] {
  const { api } = useApp();
  const [hosts, setHosts] = useState<Host[]>([]);
  const [lastUsed, setLastUsed] = useState<string | null>(null);

  useEffect(() => {
    void persisted.get(LAST_HOST_KEY).then(setLastUsed);
    const current = api();
    if (!current) {
      return;
    }

    const read = () => void listHosts(current).then(setHosts, () => undefined);
    read();
    if (refresh === Refresh.Once) {
      return;
    }

    const timer = setInterval(read, POLL_MS);

    return () => clearInterval(timer);
  }, [api, refresh]);

  return lastUsedFirst(hosts, lastUsed);
}
