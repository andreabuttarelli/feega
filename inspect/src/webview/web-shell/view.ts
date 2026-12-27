import type { HomeView } from '../home/home-bridge';
import { StartAct, type StartScreen } from '../home/start-screen';
import { ProjectKind, ProjectStatus, type AccountPage, type DeskState } from '../project-menu';

export type WebProject = { id: string; name: string; at: string; sandbox: boolean; path: string | null };

export type WebState = { email: string | null; projects: WebProject[] };

export const ENGINE_START: StartScreen = {
  title: 'where should I work?',
  line: 'your projects run on your computer or in Cloud',
  actions: [
    { id: StartAct.Device, label: 'use your device', primary: true },
    { id: StartAct.Cloud, label: 'start in cloud', primary: false }
  ]
};

export const ENGINE_CHOICE = [
  { id: StartAct.Device, label: 'Use your device' },
  { id: StartAct.Cloud, label: 'Start in Cloud' }
];

const ACCOUNT_PAGES: AccountPage[] = [
  { label: 'settings', href: '/app/settings/profile' },
  { label: 'team', href: '/app/team' },
  { label: 'billing', href: '/app/settings/billing' },
  { label: 'studios', href: '/app/studios' },
  { label: 'machines', href: '/app/machines' }
];

const envPageOf = (projects: WebProject[]): AccountPage[] => {
  const path = projects.find((one) => one.path)?.path;

  return path ? [{ label: 'env', href: `/app/env/${path.slice(path.lastIndexOf('/') + 1)}` }] : [];
};

export const homeViewOf = (state: WebState): HomeView => ({
  recents: state.projects.map((one) => ({ dir: one.id, name: one.name, at: Date.parse(one.at), exists: true })),
  open: [],
  cloud: state.projects.filter((one) => one.sandbox).map((one) => ({ id: one.id, name: one.name, cloneUrl: null })),
  email: state.email,
  signingIn: false,
  documents: '',
  agent: null,
  agents: ENGINE_CHOICE,
  moreAgents: [],
  start: ENGINE_START
});

export const deskOf = (state: WebState): DeskState => ({
  projects: state.projects.map((one) => ({ key: one.id, kind: ProjectKind.Recent, name: one.name, status: ProjectStatus.Ready, working: false, waiting: 0, current: false, at: Date.parse(one.at), icon: null })),
  cloud: state.projects.filter((one) => one.sandbox).map((one) => ({ id: one.id, name: one.name })),
  signedIn: state.email !== null,
  fullScreen: false,
  platform: 'web',
  updateReady: false,
  pages: [...ACCOUNT_PAGES, ...envPageOf(state.projects)]
});
