import type { Session } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { supabase } from './auth/supabase';
import { ConnectionKind, connect, connectionLabel, type Connection, type ConnectPorts } from './transport/connect';
import { FixtureTransport } from './transport/fixture';
import { pair } from './transport/host-pair';
import { attachHost, relayLinkOf, type Api } from './transport/relay';
import { openSocket } from './transport/socket-link';
import type { Transport } from './transport/types';

export const API_BASE = 'https://oh.feega.app';
const ONBOARDED_KEY = 'feega.onboarded';
const CONNECTION_KEY = 'feega.connection';

export enum Phase {
  Loading = 'loading',
  Ready = 'ready'
}

type AppState = {
  phase: Phase;
  onboarded: boolean;
  session: Session | null;
  connection: Connection | null;
  demo: boolean;
  transport: Transport | null;
  label: string;
  api: () => Api | null;
  finishOnboarding: () => Promise<void>;
  use: (connection: Connection) => Promise<void>;
  tryDemo: () => void;
  leave: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AppState | null>(null);

const persisted = {
  get: (key: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.getItem(key) ?? null) : SecureStore.getItemAsync(key)),
  set: (key: string, value: string) => (Platform.OS === 'web' ? Promise.resolve(void globalThis.localStorage?.setItem(key, value)) : SecureStore.setItemAsync(key, value)),
  remove: (key: string) => (Platform.OS === 'web' ? Promise.resolve(void globalThis.localStorage?.removeItem(key)) : SecureStore.deleteItemAsync(key))
};

const demoTransport = new FixtureTransport();

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState(Phase.Loading);
  const [onboarded, setOnboarded] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [demo, setDemo] = useState(false);
  const [transport, setTransport] = useState<Transport | null>(null);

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

  const use = useCallback(
    async (next: Connection) => {
      setDemo(false);
      const opened = await connect(next, ports());
      setConnection(next);
      setTransport(opened);
      next.kind !== ConnectionKind.Lan && (await persisted.set(CONNECTION_KEY, JSON.stringify(next)));
    },
    [ports]
  );

  useEffect(() => {
    if (!session || transport) {
      return;
    }

    (async () => {
      const saved = await persisted.get(CONNECTION_KEY);
      saved && (await use(JSON.parse(saved)).catch(() => persisted.remove(CONNECTION_KEY)));
    })();
  }, [session, transport, use]);

  const value = useMemo<AppState>(
    () => ({
      phase,
      onboarded,
      session,
      connection,
      demo,
      transport: demo ? demoTransport : transport,
      label: demo ? 'Demo' : connection ? connectionLabel(connection) : '',
      api,
      finishOnboarding: async () => {
        await persisted.set(ONBOARDED_KEY, '1');
        setOnboarded(true);
      },
      use,
      tryDemo: () => setDemo(true),
      leave: async () => {
        setDemo(false);
        setConnection(null);
        setTransport(null);
        await persisted.remove(CONNECTION_KEY);
      },
      signOut: async () => {
        setDemo(false);
        setConnection(null);
        setTransport(null);
        await persisted.remove(CONNECTION_KEY);
        await supabase.auth.signOut();
      }
    }),
    [phase, onboarded, session, connection, demo, transport, api, use]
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
