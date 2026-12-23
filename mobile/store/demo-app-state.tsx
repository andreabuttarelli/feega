import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Reach } from '../src/account';
import { API_BASE } from '../src/config';
import { LinkState, Recovery } from '../src/transport/reconnect';
import type { Api } from '../src/transport/relay';
import type { Transport } from '../src/transport/types';
import { DemoTransport } from './demo-transport';

export { API_BASE };

export enum Phase {
  Loading = 'loading',
  Ready = 'ready'
}

const HOUR_MS = 3_600_000;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;

const PROJECTS = [
  { id: 'p1', name: 'feega-site', framework: 'svelte', lastOpenedAt: new Date(Date.now() - 4 * 60_000).toISOString(), lastEditedAt: null, lastEditedBy: null, presence: [{}], sandbox: null },
  { id: 'p2', name: 'shop', framework: 'next', lastOpenedAt: new Date(Date.now() - 2 * HOUR_MS).toISOString(), lastEditedAt: null, lastEditedBy: null, presence: [], sandbox: 'sb-1' },
  { id: 'p3', name: 'atlas-docs', framework: 'astro', lastOpenedAt: new Date(Date.now() - 26 * HOUR_MS).toISOString(), lastEditedAt: null, lastEditedBy: null, presence: [], sandbox: null },
  { id: 'p4', name: 'journal', framework: 'react', lastOpenedAt: new Date(Date.now() - 3 * 24 * HOUR_MS).toISOString(), lastEditedAt: null, lastEditedBy: null, presence: [], sandbox: 'sb-2' }
];

const reply = (status: number, body: unknown) => Promise.resolve({ ok: status === HTTP_OK, status, json: async () => body, text: async () => JSON.stringify(body) });

const send: Api['send'] = (url) => (String(url).endsWith('/api/v1/projects') ? reply(HTTP_OK, { projects: PROJECTS }) : reply(HTTP_NOT_FOUND, {})) as unknown as ReturnType<Api['send']>;

const SESSION = { access_token: 'demo', user: { id: 'demo', email: 'ana@example.com' } } as unknown as Session;

const ACCOUNT = { reach: Reach.Ok as const, account: { name: 'Ana Rossi', email: 'ana@example.com', org: 'Rossi Studio', orgId: 'org-demo', role: 'owner' } };

const LINKED = [{ id: 'mac', label: 'MacBook Pro', online: true, state: LinkState.Connected, note: '', recovery: Recovery.Retry, paired: true }];

const transport = new DemoTransport();

type State = {
  phase: Phase;
  onboarded: boolean;
  session: Session | null;
  recovering: boolean;
  recovered: () => void;
  account: typeof ACCOUNT;
  transport: Transport;
  connected: boolean;
  openChat: string | null;
  setOpenChat: (id: string | null) => void;
  linked: typeof LINKED;
  project: string | null;
  setProject: (project: string | null) => void;
  api: () => Api | null;
  finishOnboarding: () => Promise<void>;
  use: () => Promise<void>;
  reconnect: () => void;
  pairWith: () => Promise<void>;
  drop: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<State | null>(null);

const nothing = async () => undefined;

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [openChat, setOpenChat] = useState<string | null>(null);
  const [project, setProject] = useState<string | null>(null);

  const value = useMemo<State>(
    () => ({
      phase: Phase.Ready,
      onboarded: true,
      session: SESSION,
      recovering: false,
      recovered: () => undefined,
      account: ACCOUNT,
      transport,
      connected: true,
      openChat,
      setOpenChat,
      linked: LINKED,
      project,
      setProject,
      api: () => ({ base: API_BASE, token: 'demo', send }),
      finishOnboarding: nothing,
      use: nothing,
      reconnect: () => undefined,
      pairWith: nothing,
      drop: nothing,
      signOut: nothing
    }),
    [openChat, project]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useApp = (): State => {
  const state = useContext(Ctx);
  if (!state) {
    throw new Error('useApp needs AppStateProvider');
  }

  return state;
};
