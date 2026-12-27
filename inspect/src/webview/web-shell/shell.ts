import type { HomeBridge, HomeView } from '../home/home-bridge';
import { withDraft } from '../home/hand-draft';
import { StartAct } from '../home/start-screen';
import type { DeskBridge, DeskState } from '../project-menu';
import { deskOf, homeViewOf, type WebState } from './view';

export enum WebPath {
  Cloud = '/app/cloud',
  Device = '/app/machines',
  Settings = '/app/settings/profile',
  SignIn = '/login'
}

export type WebPorts = { load: () => Promise<WebState>; go: (path: string) => void };

export type WebShell = { stretchesPages: true; home: HomeBridge; desk: DeskBridge };

const ENGINE_PATH: Record<string, WebPath> = { [StartAct.Cloud]: WebPath.Cloud, [StartAct.Device]: WebPath.Device };

const nothing = () => undefined;

export function webShell(ports: WebPorts): WebShell {
  let loaded: Promise<WebState> | null = null;
  const state = (): Promise<WebState> => (loaded ??= ports.load());

  const pathOf = async (id: string): Promise<string | null> => {
    const path = (await state()).projects.find((one) => one.id === id)?.path ?? null;
    path && ports.go(path);

    return path;
  };

  const home: HomeBridge = {
    landing: () => ({ coming: false, arrival: null }),
    onArrival: nothing,
    arrived: nothing,
    state: async (): Promise<HomeView> => homeViewOf(await state()),
    onState: nothing,
    open: async (dir) => ((await pathOf(dir)) ? { ok: true } : { ok: false, reason: 'that project has no page yet' }),
    switchTo: (key) => void pathOf(key),
    forget: nothing,
    ask: async () => ({ kind: 'none' }),
    chooseAgent: (id, kept) => {
      const path = ENGINE_PATH[id];
      path && ports.go(withDraft(path, kept));
    },
    signIn: () => ports.go(WebPath.SignIn),
    cloud: () => ports.go(WebPath.Cloud),
    settings: () => ports.go(WebPath.Settings),
    threadNow: nothing,
    onProduct: nothing,
    onFlush: nothing,
    flushed: nothing,
    keepStage: nothing
  };

  const desk: DeskBridge = {
    state: async (): Promise<DeskState> => deskOf(await state()),
    onState: nothing,
    act: nothing,
    summary: nothing
  };

  return { stretchesPages: true, home, desk };
}
