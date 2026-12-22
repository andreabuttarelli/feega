import { GUTTER } from '../../../packages/home-ui/src/chrome';
import type { HomeHost } from '../../../packages/home-ui/src/host';

const MAC_TITLEBAR_INSET = 80;

const INSET: Record<string, number> = { darwin: MAC_TITLEBAR_INSET };

export const barInset = (host: Pick<HomeHost, 'titlebarInset'>, fullScreen: boolean) => (fullScreen ? GUTTER : host.titlebarInset);

export type HomeBridge = {
  openDir: HomeHost['open'];
  pickFolder: HomeHost['pickFolder'];
  pickParent: HomeHost['pickParent'];
  createProject: HomeHost['create'];
  openInBrowser: HomeHost['openInBrowser'];
  cloneProject: HomeHost['clone'];
  migrateSite: HomeHost['migrate'];
};

export const desktopHost = (bridge: HomeBridge, platform: string): HomeHost => ({
  titlebarInset: INSET[platform] ?? GUTTER,
  open: (dir) => bridge.openDir(dir),
  pickFolder: () => bridge.pickFolder(),
  pickParent: () => bridge.pickParent(),
  create: (ask) => bridge.createProject(ask),
  openInBrowser: (id) => bridge.openInBrowser(id),
  clone: (id) => bridge.cloneProject(id),
  migrate: (ask) => bridge.migrateSite(ask)
});
