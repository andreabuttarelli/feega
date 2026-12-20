import type { Session } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { supabase } from './auth/supabase';
import { ConnectionKind, connect, connectionLabel, type Connection, type ConnectPorts } from './transport/connect';
import { FixtureTransport } from './transport/fixture';
import { Hub, type Source } from './transport/hub';
import { pair } from './transport/host-pair';
import { attachHost, relayLinkOf, type Api } from './transport/relay';
import { openSocket } from './transport/socket-link';
import type { Transport } from './transport/types';

export const API_BASE = 'https://oh.feega.app';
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
  transport: Transport | null;
  linked: { id: string; label: string }[];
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

const idOf = (connection: Connection): string => (connection.kind === ConnectionKind.Lan ? `lan-${connection.offer.host.replaceAll('.', '-')}` : connection.hostId);

const nameOf = (connection: Connection): string => (connection.kind === ConnectionKind.Lan ? connection.offer.host : connection.name);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState(Phase.Loading);
  const [onboarded, setOnboarded] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState(false);
  const [links, setLinks] = useState<Linked[]>([]);
  const [project, setProject] = useState<string | null>(null);

  const api = useCallback((): Api | null => (session ? { base: API_BASE, token: session.access_token, send: fetch as unknown as Api['send'] } : null), [session]);

  const ports = useCallback(
    (): ConnectPorts => ({
      pair: (offer) => pair(offer),
      relay: async (hostId) => {
        const current = api();
        if (!current) {
          throw new Error('Sign in first.');
        }

        const ticket = await attachHost(current, hostId);

        return relayLinkOf(ticket.url, fetch as unknown as Api['send']);
      },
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
    const keep = next.map((link) => link.connection).filter((connection) => connection.kind !== ConnectionKind.Lan);
    await persisted.set(CONNECTIONS_KEY, JSON.stringify(keep));
  }, []);

  const use = useCallback(
    async (connection: Connection) => {
      setDemo(false);
      const transport = await connect(connection, ports());
      const link: Linked = { id: idOf(connection), label: nameOf(connection), connection, source: { id: idOf(connection), label: nameOf(connection), transport } };
      setLinks((current) => {
        const next = [...current.filter((existing) => existing.id !== link.id), link];
        void remember(next);

        return next;
      });
    },
    [ports, remember]
  );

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
      setLinks((current) => {
        const next = current.filter((link) => link.id !== id);
        void remember(next);

        return next;
      });
    },
    [remember]
  );

  const hub = useMemo(() => (links.length ? new Hub(links.map((link) => link.source)) : null), [links]);

  const value = useMemo<AppState>(
    () => ({
      phase,
      onboarded,
      session,
      demo,
      transport: demo ? demoTransport : hub,
      linked: links.map((link) => ({ id: link.id, label: connectionLabel(link.connection) })),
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
    [phase, onboarded, session, demo, hub, links, project, api, use, drop]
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
