import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Reach } from '../src/account';
import { API_BASE } from '../src/config';
import { LinkState, Recovery } from '../src/transport/reconnect';
import type { Api } from '../src/transport/relay';
import type { Transport } from '../src/transport/types';
import { EmptyTransport } from '../src/transport/empty';
import { DemoTransport } from './demo-transport';

export { API_BASE };

export enum Phase {
  Loading = 'loading',
  Ready = 'ready'
}

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;

const MINUTE_MS = 60_000;

const project = (id: string, name: string, framework: string, minutes: number, live: boolean, sandbox: string | null) => ({ id, name, framework, lastOpenedAt: new Date(Date.now() - minutes * MINUTE_MS).toISOString(), lastEditedAt: null, lastEditedBy: null, presence: live ? [{}] : [], sandbox });

const PROJECTS = [
  project('p1', 'feega-site', 'svelte', 4, true, null),
  project('p2', 'shop', 'next', 120, false, 'sb-1'),
  project('p3', 'atlas-docs', 'astro', 1560, false, null),
  project('p4', 'journal', 'react', 4320, false, 'sb-2'),
  project('p5', 'studio-pages', 'vue', 5760, false, null),
  project('p6', 'notes-app', 'react', 8640, false, 'sb-3'),
  project('p7', 'docs-site', 'svelte', 11520, false, null),
  project('p8', 'landing-kit', 'astro', 14400, false, 'sb-4')
];

const reply = (status: number, body: unknown) => Promise.resolve({ ok: status === HTTP_OK, status, json: async () => body, text: async () => JSON.stringify(body) });

const BODY_OF: Record<string, unknown> = {
  '/api/v1/projects': { projects: PROJECTS },
  '/api/v1/billing/credit-plan': { data: { orgId: 'org-demo', canBuy: true, managedOn: 'web' } }
};

const LIVE_PATHS = ['/api/v1/apps'];

const send: Api['send'] = (url, init) => {
  const path = new URL(String(url)).pathname;
  if (LIVE_PATHS.includes(path)) {
    return fetch(String(url), init) as unknown as ReturnType<Api['send']>;
  }
  const body = BODY_OF[path];

  return (body ? reply(HTTP_OK, body) : reply(HTTP_NOT_FOUND, {})) as unknown as ReturnType<Api['send']>;
};

const SESSION = { access_token: 'demo', user: { id: 'demo', email: 'ana@example.com' } } as unknown as Session;

const ACCOUNT = { reach: Reach.Ok as const, account: { name: 'Ana Rossi', email: 'ana@example.com', org: 'Rossi Studio', orgId: 'org-demo', role: 'owner' } };

const LINKED = [
  { id: 'mac', label: 'MacBook Pro', online: true, state: LinkState.Connected, note: '', recovery: Recovery.Retry, paired: true },
  { id: 'cloud', label: 'Feega Cloud', online: true, state: LinkState.Connected, note: '', recovery: Recovery.Retry, paired: false }
];

const bare = (): boolean => new URLSearchParams(globalThis.location?.search ?? '').get('empty') === '1';

const transport = bare() ? new EmptyTransport() : new DemoTransport();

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
      connected: !bare(),
      openChat,
      setOpenChat,
      linked: bare() ? [] : LINKED,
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
