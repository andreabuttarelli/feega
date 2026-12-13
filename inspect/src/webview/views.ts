import { TabRow } from '../messages';

export enum ViewKind {
  Editor = 'editor',
  PagesCanvas = 'pages-canvas',
  ComponentsCanvas = 'components-canvas',
  Focus = 'focus'
}

export enum ViewIcon {
  House = 'house',
  Grid = 'grid',
  Boxes = 'boxes',
  Component = 'component'
}

export enum Chrome {
  Full = 'full',
  Bare = 'bare'
}

export enum HostKind {
  Browser = 'browser',
  Desktop = 'desktop',
  VsCode = 'vscode'
}

export enum Presentation {
  TopRow = 'top-row',
  ShellTabs = 'shell-tabs'
}

export enum Embedding {
  Standalone = 'standalone',
  Cloud = 'cloud'
}

export enum FocusControl {
  Zoom = 'zoom',
  Transparent = 'transparent'
}

type ViewSpec = { title: (name: string) => string; icon: ViewIcon; closable: boolean; controls: FocusControl[]; chrome: Chrome; beside: boolean };

export const VIEWS: Record<ViewKind, ViewSpec> = {
  [ViewKind.Editor]: { title: () => 'Page', icon: ViewIcon.House, closable: false, controls: [], chrome: Chrome.Full, beside: false },
  [ViewKind.PagesCanvas]: { title: () => 'Flows', icon: ViewIcon.Grid, closable: false, controls: [], chrome: Chrome.Bare, beside: true },
  [ViewKind.ComponentsCanvas]: { title: () => 'Components canvas', icon: ViewIcon.Boxes, closable: true, controls: [], chrome: Chrome.Bare, beside: false },
  [ViewKind.Focus]: { title: (name) => name, icon: ViewIcon.Component, closable: true, controls: [FocusControl.Zoom, FocusControl.Transparent], chrome: Chrome.Full, beside: false }
};

const PRESENTATION: Record<HostKind, Presentation> = {
  [HostKind.Browser]: Presentation.TopRow,
  [HostKind.Desktop]: Presentation.ShellTabs,
  [HostKind.VsCode]: Presentation.TopRow
};

export const presentationOf = (host: HostKind): Presentation => PRESENTATION[host];

export enum SettingsRoute {
  Submenus = 'submenus',
  DesktopPage = 'desktop-page'
}

const SETTINGS_ROUTE: Record<HostKind, SettingsRoute> = {
  [HostKind.Browser]: SettingsRoute.Submenus,
  [HostKind.Desktop]: SettingsRoute.DesktopPage,
  [HostKind.VsCode]: SettingsRoute.Submenus
};

export const settingsRouteOf = (host: HostKind): SettingsRoute => SETTINGS_ROUTE[host];

export type ViewTab = { id: string; kind: ViewKind; title: string; icon: ViewIcon; closable: boolean; active: boolean };

export type OpenViews = { focus: string | null; components: boolean };

const tabOf = (kind: ViewKind, name: string, active: ViewKind): ViewTab => ({ id: kind, kind, title: VIEWS[kind].title(name), icon: VIEWS[kind].icon, closable: VIEWS[kind].closable, active: kind === active });

const IN_EDITOR_TAB: ViewKind[] = [ViewKind.Editor, ViewKind.Focus];

export const inEditorTab = (kind: ViewKind): boolean => IN_EDITOR_TAB.includes(kind);

export const projectTabOn = (tabActive: boolean, view: ViewKind): boolean => tabActive && Object.values(ViewKind).includes(view);

export function tabsOf(open: OpenViews, active: ViewKind): ViewTab[] {
  const editor = { ...tabOf(ViewKind.Editor, '', active), active: inEditorTab(active) };
  const tabs = [editor];
  if (open.components) {
    tabs.push(tabOf(ViewKind.ComponentsCanvas, '', active));
  }
  return tabs;
}

export const rowTabsOf = (project: string, tabs: ViewTab[]): ViewTab[] => tabs.map((tab) => (tab.kind === ViewKind.Editor ? { ...tab, title: project } : tab));

export const rowShownOf = (presentation: Presentation, row: TabRow, tabs: ViewTab[], embedding: Embedding): boolean => presentation === Presentation.TopRow && row === TabRow.Shown && embedding === Embedding.Standalone && tabs.length > 1;

export const shellTabsOf =(tabs: ViewTab[]): ViewTab[] => tabs.filter((tab) => tab.kind !== ViewKind.Editor);

export const shellTitleOf = (project: string, title: string): string => `${project} · ${title}`;

export const barControlsOf = (kind: ViewKind): FocusControl[] => VIEWS[kind].controls;

export const besideOf = (kind: ViewKind): boolean => VIEWS[kind].beside;

export const chromeOf = (kind: ViewKind): Chrome => VIEWS[kind].chrome;

const FLOWS_KEY = 'g';

export const isFlowsKey = (e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }): boolean => e.key.toLowerCase() === FLOWS_KEY && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey;
