import type { Session } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { fetchAccount, Reach, type AccountReach } from './account';
import { supabase } from './auth/supabase';
import { listProjects, projectOfHost } from './projects';
import { ConnectionKind, connect, connectionLabel, type Connection, type ConnectPorts } from './transport/connect';
import { EmptyTransport } from './transport/empty';
import { FixtureTransport } from './transport/fixture';
import { Hub, type Source } from './transport/hub';
import type { HostTransport } from './transport/host';
import { Recovery, recoveryOf, retryDelay } from './transport/reconnect';
import { pair } from './transport/host-pair';
import { attachHost, listHosts, relayLinkOf, webFetch, type Api } from './transport/relay';
import { openSocket } from './transport/socket-link';
import type { Transport } from './transport/types';

import { API_BASE, SUPABASE } from './config';

export { API_BASE };
const ONBOARDED_KEY = 'feega.onboarded';
const CONNECTIONS_KEY = 'feega.connections';

export enum Phase {
  Loading = 'loading',
  Ready = 'ready'
}

type Linked = { id: string; label: string; connection: Connection; source: Source };

type AppState = {
  phase: Phase;
  onboarded: boolean;
  session: Session | null;
  demo: boolean;
  account: AccountReach | null;
  transport: Transport;
  connected: boolean;
  openChat: string | null;
  setOpenChat: (id: string | null) => void;
  linked: { id: string; label: string; online: boolean; recovery: Recovery }[];
  project: string | null;
  setProject: (project: string | null) => void;
  api: () => Api | null;
  finishOnboarding: () => Promise<void>;
  use: (connection: Connection) => Promise<void>;
  drop: (id: string) => Promise<void>;
  tryDemo: () => void;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AppState | null>(null);

const persisted = {
  get: (key: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.getItem(key) ?? null) : SecureStore.getItemAsync(key)),
  set: (key: string, value: string) => (Platform.OS === 'web' ? Promise.resolve(void globalThis.localStorage?.setItem(key, value)) : SecureStore.setItemAsync(key, value)),
  remove: (key: string) => (Platform.OS === 'web' ? Promise.resolve(void globalThis.localStorage?.removeItem(key)) : SecureStore.deleteItemAsync(key))
};

const demoTransport = new FixtureTransport();
const emptyTransport = new EmptyTransport();

const idOf = (connection: Connection): string => {
  if (connection.kind === ConnectionKind.Lan) {
    return `lan-${connection.offer.host.replaceAll('.', '-')}`;
  }

  return connection.kind === ConnectionKind.Link ? `link-${connection.name}` : connection.hostId;
};

const nameOf = (connection: Connection): string => (connection.kind === ConnectionKind.Lan ? connection.offer.host : connection.name);

const isTemporary = (connection: Connection): connection is Extract<Connection, { kind: ConnectionKind.Lan | ConnectionKind.Link }> => connection.kind === ConnectionKind.Lan || connection.kind === ConnectionKind.Link;

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState(Phase.Loading);
  const [onboarded, setOnboarded] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState(!SUPABASE.configured);
  const [links, setLinks] = useState<Linked[]>([]);
  const [project, setProject] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountReach | null>(null);
  const [openChat, setOpenChat] = useState<string | null>(null);
  const [offline, setOffline] = useState<string[]>([]);
  const dropped = useRef(new Set<string>());
  const linksNow = useRef<Linked[]>([]);
  linksNow.current = links;
  const latestUse = useRef<(connection: Connection) => Promise<void>>(async () => undefined);

  const api = useCallback((): Api | null => (session ? { base: API_BASE, token: session.access_token, send: webFetch } : null), [session]);

  const ports = useCallback(
    (): ConnectPorts => ({
      pair: (offer) => pair(offer),
      relay: async (hostId) => {
        const current = api();
        if (!current) {
          throw new Error('Sign in first.');
        }

        const ticket = await attachHost(current, hostId);

        return relayLinkOf(ticket.url, webFetch);
      },
      link: (link) => relayLinkOf(link, webFetch),
      open: openSocket
    }),
    [api]
  );

  useEffect(() => {
    (async () => {
      setOnboarded((await persisted.get(ONBOARDED_KEY)) === '1');
      const stored = await supabase.auth.getSession();
      setSession(stored.data.session);
      setPhase(Phase.Ready);
    })();

    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));

    return () => data.subscription.unsubscribe();
  }, []);

  const remember = useCallback(async (next: Linked[]) => {
    const keep = next.map((link) => link.connection).filter((connection) => !isTemporary(connection));
    await persisted.set(CONNECTIONS_KEY, JSON.stringify(keep));
  }, []);

  const linkedProject = useCallback(
    async (connection: Connection): Promise<string | null> => {
      const current = api();
      if (!current || isTemporary(connection)) {
        return null;
      }

      try {
        const [hosts, projects] = await Promise.all([listHosts(current), listProjects(current)]);
        const host = hosts.find((candidate) => candidate.id === connection.hostId);

        return host ? projectOfHost(host, projects) : null;
      } catch {
        return null;
      }
    },
    [api]
  );

  const use = useCallback(
    async (connection: Connection) => {
      setDemo(false);
      const transport = await connect(connection, ports());
      const project = await linkedProject(connection);
      const id = idOf(connection);
      const link: Linked = { id, label: nameOf(connection), connection, source: { id, label: nameOf(connection), project, transport } };
      dropped.current.delete(id);
      setOffline((current) => current.filter((name) => name !== id));
      setLinks((current) => {
        const next = [...current.filter((existing) => existing.id !== link.id), link];
        void remember(next);

        return next;
      });
      transport.closed(() => void lost(connection, transport));
    },
    [ports, remember, linkedProject]
  );

  const lost = (connection: Connection, closing: HostTransport) => {
    const id = idOf(connection);
    if (dropped.current.has(id) || !linksNow.current.some((link) => link.id === id && link.source.transport === closing)) {
      return;
    }

    setOffline((names) => [...new Set([...names, id])]);
    recoveryOf(connection.kind) === Recovery.Retry && void retry(connection, 0);
  };

  const retry = async (connection: Connection, attempt: number): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, retryDelay(attempt)));
    if (dropped.current.has(idOf(connection))) {
      return;
    }

    try {
      await latestUse.current(connection);
    } catch {
      await retry(connection, attempt + 1);
    }
  };

  useEffect(() => {
    if (!session || links.length) {
      return;
    }

    (async () => {
      const saved: Connection[] = JSON.parse((await persisted.get(CONNECTIONS_KEY)) ?? '[]');
      await Promise.allSettled(saved.map((connection) => use(connection)));
    })();
  }, [session]);

  const drop = useCallback(
    async (id: string) => {
      dropped.current.add(id);
      setLinks((current) => {
        const next = current.filter((link) => link.id !== id);
        void remember(next);

        return next;
      });
    },
    [remember]
  );

  useEffect(() => {
    if (!session) {
      setAccount(null);
      return;
    }

    (async () => {
      const first = await fetchAccount({ base: API_BASE, token: session.access_token, send: webFetch });
      if (first.reach !== Reach.SignedOut) {
        setAccount(first);
        return;
      }

      const renewed = await supabase.auth.refreshSession();
      const token = renewed.data.session?.access_token;
      setAccount(token ? await fetchAccount({ base: API_BASE, token, send: webFetch }) : first);
    })();
  }, [session]);

  latestUse.current = use;

  const hub = useMemo(() => (links.length ? new Hub(links.map((link) => link.source)) : null), [links]);

  const value = useMemo<AppState>(
    () => ({
      phase,
      onboarded,
      session,
      demo,
      account,
      transport: demo ? demoTransport : hub ?? emptyTransport,
      connected: demo || hub !== null,
      openChat,
      setOpenChat,
      linked: links.map((link) => ({ id: link.id, label: connectionLabel(link.connection), online: !offline.includes(link.id), recovery: recoveryOf(link.connection.kind) })),
      project,
      setProject,
      api,
      finishOnboarding: async () => {
        await persisted.set(ONBOARDED_KEY, '1');
        setOnboarded(true);
      },
      use,
      drop,
      tryDemo: () => setDemo(true),
      signOut: async () => {
        setDemo(false);
        setLinks([]);
        setProject(null);
        await persisted.remove(CONNECTIONS_KEY);
        await supabase.auth.signOut();
      }
    }),
    [phase, onboarded, session, demo, account, openChat, hub, links, offline, project, api, use, drop]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useApp = (): AppState => {
  const state = useContext(Ctx);
  if (!state) {
    throw new Error('useApp needs AppStateProvider');
  }

  return state;
};
