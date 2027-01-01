import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Reach } from '../src/account';
import { API_BASE } from '../src/config';
import { LinkState, Recovery } from '../src/transport/reconnect';
import type { Api } from '../src/transport/relay';
import type { Transport } from '../src/transport/types';
import { EmptyTransport } from '../src/transport/empty';
import { ONE_CHAT } from '../src/state/one-chat';
import { book, loadBook } from '../src/transport/trail-book';
import { TrailTransport } from '../src/transport/trail-transport';
import { DemoTransport } from './demo-transport';

export { API_BASE };

export enum Phase {
  Loading = 'loading',
  Ready = 'ready'
}

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;

const MINUTE_MS = 60_000;

const project = (id: string, name: string, framework: string, minutes: number, live: boolean, sandbox: string | null, repo: string | null = null) => ({ id, name, framework, repo, lastOpenedAt: new Date(Date.now() - minutes * MINUTE_MS).toISOString(), lastEditedAt: null, lastEditedBy: null, presence: live ? [{}] : [], sandbox });

const SHOTS = process.env.FEEGA_STORE_SHOTS === '1';

const PROJECTS = [
  ...(SHOTS ? [project('p0', 'site', 'svelte', 2, true, null, 'anarossi/site')] : []),
  project('p1', 'feega-site', 'svelte', 4, true, null, 'anarossi/feega-site'),
  project('p2', 'shop', 'next', 120, false, ONE_CHAT ? null : 'sb-1', 'rossi-studio/shop'),
  project('p3', 'atlas-docs', 'astro', 1560, false, null, 'rossi-studio/atlas-docs'),
  project('p4', 'journal', 'react', 4320, false, 'sb-2', 'anarossi/journal'),
  project('p5', 'studio-pages', 'vue', 5760, false, null),
  project('p6', 'notes-app', 'react', 8640, false, 'sb-3'),
  project('p7', 'docs-site', 'svelte', 9, false, null),
  project('p8', 'landing-kit', 'astro', 14400, false, 'sb-4')
];

const reply = (status: number, body: unknown) => Promise.resolve({ ok: status === HTTP_OK, status, json: async () => body, text: async () => JSON.stringify(body) });

const BODY_OF: Record<string, unknown> = {
  '/api/v1/projects/personal': { id: 'space' },
  '/api/cloud/sandbox/open': { outcome: 'creating' },
  '/api/cloud/sandbox/status': { state: 'creating' },
  '/api/v1/projects': { projects: PROJECTS },
  '/api/v1/billing/credit-plan': { data: { orgId: 'org-demo', canBuy: true, managedOn: 'web' } }
};

const send: Api['send'] = (url) => {
  if (first === First.NoProjects && new URL(String(url)).pathname === '/api/v1/projects') {
    return reply(HTTP_OK, { projects: [] }) as unknown as ReturnType<Api['send']>;
  }

  const body = BODY_OF[new URL(String(url)).pathname];

  return (body ? reply(HTTP_OK, body) : reply(HTTP_NOT_FOUND, {})) as unknown as ReturnType<Api['send']>;
};

const SESSION = { access_token: 'demo', user: { id: 'demo', email: 'ana@example.com' } } as unknown as Session;

const ACCOUNT = { reach: Reach.Ok as const, account: { name: 'Ana Rossi', email: 'ana@example.com', org: 'Rossi Studio', orgId: 'org-demo', role: 'owner' } };

const LINKED = [
  { id: 'mac', label: 'MacBook Pro', online: true, state: LinkState.Connected, note: '', recovery: Recovery.Retry, paired: true },
  { id: 'cloud', label: 'Feega Cloud', online: true, state: LinkState.Connected, note: '', recovery: Recovery.Retry, paired: false }
];

const off = (): boolean => new URLSearchParams(globalThis.location?.search ?? '').get('off') === '1';

const bare = (): boolean => new URLSearchParams(globalThis.location?.search ?? '').get('empty') === '1';

enum First {
  SignedOut = 'out',
  NoProjects = 'new',
  WithProjects = 'back'
}

const first = new URLSearchParams(globalThis.location?.search ?? '').get('first') as First | null;

const cloudOnly = (): boolean => new URLSearchParams(globalThis.location?.search ?? '').get('cloud') === '1';

const unlinked = (): boolean => bare() || first !== null;

const rawTransport = unlinked() ? new EmptyTransport() : new DemoTransport();

const demoMode = (): string | null => new URLSearchParams(globalThis.location?.search ?? '').get('demo');

if (ONE_CHAT) {
  void loadBook().then(async () => {
    const mode = demoMode();
    if (mode !== 'moving' && mode !== 'moved') {
      return;
    }

    await book.begin('trail-demo', { chat: 'mac|demo-site', project: 'site' });
    if (mode === 'moved') {
      await book.move('trail-demo', { chat: 'mac|demo-shop', project: 'shop' });
    }
  });
}

const transport: Transport = ONE_CHAT ? new TrailTransport(rawTransport, book) : rawTransport;

type State = {
  phase: Phase;
  settled: boolean;
  away: boolean;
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
  enterProject: () => Promise<Transport>;
  projectOpen: () => boolean;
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
  const [session, setSession] = useState<Session | null>(first === First.SignedOut ? null : SESSION);
  const [onboarded, setOnboarded] = useState(first === null);

  Object.assign(globalThis, { demoSignIn: () => setSession(SESSION) });

  const value = useMemo<State>(
    () => ({
      phase: Phase.Ready,
      settled: true,
      away: unlinked() || cloudOnly() || off(),
      onboarded,
      session,
      recovering: false,
      recovered: () => undefined,
      account: ACCOUNT,
      transport,
      connected: !unlinked(),
      openChat,
      setOpenChat,
      linked: unlinked() || cloudOnly() ? [] : off() ? LINKED.map((link) => ({ ...link, online: false })) : LINKED,
      project,
      setProject,
      api: () => ({ base: API_BASE, token: 'demo', send }),
      finishOnboarding: async () => setOnboarded(true),
      enterProject: async () => transport,
      projectOpen: () => true,
      use: nothing,
      reconnect: () => undefined,
      pairWith: nothing,
      drop: nothing,
      signOut: nothing
    }),
    [openChat, project, session, onboarded]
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
