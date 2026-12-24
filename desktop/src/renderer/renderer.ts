import { FolderEntry } from '../../../packages/home-ui/src/host';
import { art, dashboardView as homeDashboard, emptyDraft, HeadActions, newProjectView as homeNewProject } from '../../../packages/home-ui/src/home-view';
import { applyChrome } from '../../../packages/home-ui/src/chrome';
import { AskScreen, createFlow, type Flow } from '../../../packages/home-ui/src/new-project/flow';
import { newProjectFlowOn, slowMs } from '../../../packages/home-ui/src/new-project/flag';
import { designImporter, type DesignRead } from '../../../packages/home-ui/src/new-project/design-importer';
import type { ConnectAnswer } from '../main/new-project/design-read';
import { barInset, desktopHost } from './home-host';
import { hostPorts, type HostBridge } from './new-project-ports';
import library from 'feega:library-items';
import { ANY_COLLECTION, collectionChoices, type CollectionChoice, type CollectionOption } from '../../../packages/library/src/collections';
import { fittedHeight, previewSize } from '../../../packages/library/src/live-preview';
import { libraryListings } from '../../../packages/library/src/page-model';
import { MARKETPLACE_PLUGINS, Shelf, componentItems, type MarketItem } from '../main/marketplace';
import { platformRow } from '../main/platform';
import { DETAIL_SECTIONS, DEVICE_WIDTH, Device, DetailKind, DetailSection, PreviewTheme, UseState, findItem, marketKey, previewSrc, useStateOf } from '../main/market-detail';
import type { Stack } from '../../../cli/lib/scaffold/stacks';
import type { Template } from '../../../cli/lib/scaffold/templates';
import { Step } from '../../../cli/lib/scaffold/step';
import { githubRowOf } from '../../../inspect/src/webview/github-view';
import { el, pill, run, type View } from '../../../packages/home-ui/src/dom';
import { inChatLayout } from '../../../inspect/src/webview/chat-layout';
import { launchView, projectRail, type LaunchPorts } from './launch-shell';
import { takeThread } from './thread';
import { productView } from './product-shell';
import { ICON_HOME } from './nav-icons';
import type { SignInProvider } from '../../../inspect/src/messages';
import { ViewKind, projectTabOn, shellTitleOf } from '../../../inspect/src/webview/views';
import { Link, NodeStatus, TabStatus, UpdateState, type AskOutcome, type ShellState, type TabInfo, type UpdateInfo, type ViewInfo } from '../main/types';
import { Control, controlOf, groupedSettings, type SettingKey, type SettingRow, type SettingValue } from '../../../inspect/src/settings';
import { teamPage, type TeamHomeBridge } from './team-home';
import { NavItem, shellView } from './app-shell';
import { teamMenuOf } from '../../../inspect/src/webview/team-view';
import { MENU_HASH, MenuState } from '../main/menu-layer';
import { accountMenuText } from './account-label';
import { NoticeAction, noticeFor, noticeKey } from './update-notice';

type Bridge = {
  platform: string;
  state: () => Promise<ShellState>;
  signIn: (provider?: SignInProvider) => Promise<void>;
  cancelSignIn: () => Promise<void>;
  signOut: () => Promise<void>;
  skip: () => Promise<void>;
  pickFolder: () => Promise<void>;
  refreshProjects: () => Promise<void>;
  openInBrowser: (projectId: string) => Promise<void>;
  cloneProject: (projectId: string) => Promise<void>;
  openDir: (dir: string, follow?: string, lines?: unknown) => Promise<void>;
  closeTab: (id: string) => Promise<void>;
  retryTab: (id: string) => Promise<void>;
  activate: (id: string | null) => Promise<void>;
  pickView: (id: string, view: string) => Promise<void>;
  dropView: (id: string, view: string) => Promise<void>;
  setEditorSetting: (key: SettingKey, value: SettingValue) => Promise<void>;
  setPreferences: (change: Partial<ShellState['preferences']>) => Promise<void>;
  openLink: (link: Link) => Promise<void>;
  overlay: (open: boolean) => Promise<void>;
  menu: (state: MenuState) => Promise<void>;
  chooseTeam: (id: string) => Promise<void>;
  manageTeam: () => Promise<void>;
  teamOp: TeamHomeBridge['teamOp'];
  createTeam: TeamHomeBridge['createTeam'];
  acceptInvite: TeamHomeBridge['acceptInvite'];
  openSettings: () => void;
  checkUpdates: () => Promise<void>;
  installUpdate: () => Promise<void>;
  quit: () => Promise<void>;
  checkNode: () => Promise<boolean>;
  pickParent: () => Promise<string | null>;
  createProject: (ask: { parent: string; name: string; stack: Stack; template: Template }) => Promise<void>;
  dismissInvite: () => Promise<void>;
  clearProject: () => Promise<void>;
  openUrl: (url: string) => Promise<void>;
  copy: (text: string) => Promise<void>;
  newProject: HostBridge;
  designRead: (file: string) => Promise<DesignRead>;
  designConnect: () => Promise<ConnectAnswer>;
  queueAsk: (id: string, text: string) => Promise<void>;
  cloneRepo: (url: string) => Promise<void>;
  askAgent: (text: string, brief: unknown) => Promise<AskOutcome>;
  chooseAgent: (id: string) => Promise<void>;
  signInAgent: () => Promise<boolean>;
  holdNewAsk: (text: string) => Promise<void>;
  threadNow: (lines: unknown) => Promise<void>;
  forgetRecent: (dir: string) => Promise<void>;
  newAppSwitch: (on: boolean) => void;
  onRoute: (listener: (route: string) => void) => void;
  onSettings: (listener: () => void) => void;
  onState: (listener: (state: ShellState) => void) => void;
};

const bridge = (window as unknown as { feega: Bridge }).feega;
document.documentElement.dataset.platform = bridge.platform;
const bar = document.getElementById('bar') as HTMLElement;
const main = document.getElementById('main') as HTMLElement;

const PLUS = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 2.5v11M2.5 8h11"/></svg>';
const BAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>';
const CROSS = '<svg viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M1 1l6 6M7 1L1 7"/></svg>';


const FRIENDLY: [RegExp, string][] = [
  [/no web app/i, 'no web app (package.json) found in this folder.'],
  [/EADDRINUSE/i, 'a port needed by the dev server is already in use.'],
  [/not found|ENOENT/i, 'something the dev server needs was not found.']
];

const explain = (tab: TabInfo) => {
  const text = [tab.message, ...tab.log].join('\n');
  return FRIENDLY.find(([pattern]) => pattern.test(text))?.[1] ?? tab.message;
};

enum Route {
  Home = 'home',
  Settings = 'settings',
  Team = 'team',
  NewProject = 'new-project',
  Marketplace = 'marketplace'
}

const PORT_MIN = 1024;
const PORT_MAX = 65535;
const DEFAULT_CUSTOM_PORT = 4100;
const AUTO_PORT = 0;

let route = Route.Home;
let overlayOn = false;
let rendered = new Set<string>();
let lastState: ShellState | null = null;
let shownKey = '';

const tabChip = (tab: TabInfo, active: boolean, fresh: boolean) => {
  const close = el('span', { class: 'x', html: CROSS, title: 'close', on: run(() => bridge.closeTab(tab.id)) });
  close.addEventListener('click', (event) => event.stopPropagation());
  const open = tab.views.length ? () => bridge.pickView(tab.id, ViewKind.Editor) : () => bridge.activate(tab.id);
  const own = projectTabOn(active, tab.view as ViewKind);
  return el('button', { class: `tab${own ? ' on' : ''}${fresh ? ' fresh' : ''}`, on: run(open) }, el('span', { class: `dot ${tab.status}` }), el('span', { class: 'name', text: tab.name }), close);
};

const viewChip = (tab: TabInfo, view: ViewInfo, active: boolean, fresh: boolean) => {
  const close = el('span', { class: 'x', html: CROSS, title: 'close', on: run(() => bridge.dropView(tab.id, view.id)) });
  close.addEventListener('click', (event) => event.stopPropagation());
  const chip = el('button', { class: `tab view${active && tab.view === view.id ? ' on' : ''}${fresh ? ' fresh' : ''}`, on: run(() => bridge.pickView(tab.id, view.id)) }, el('span', { class: 'name', text: shellTitleOf(tab.name, view.title) }));
  if (view.closable) {
    chip.append(close);
  }
  return chip;
};

const tabChips = (tab: TabInfo, active: boolean, known: Set<string>) => [tabChip(tab, active, !known.has(tab.id)), ...tab.views.filter((view) => view.id !== ViewKind.Editor).map((view) => viewChip(tab, view, active, !known.has(`${tab.id}/${view.id}`)))];

const goMarketplace = () => {
  showRoute(Route.Marketplace);
  void bridge.activate(null);
};

const goHome = () => {
  showRoute(Route.Home);
  void bridge.activate(null);
};

const showRoute = (next: Route) => {
  route = next;
  if (next !== Route.NewProject) {
    legacyForm = false;
  }
  syncOverlay();
  if (lastState) {
    render(lastState);
  }
};

const syncOverlay = () => {
  const wanted = route === Route.Settings;
  if (wanted === overlayOn) {
    return;
  }
  overlayOn = wanted;
  void bridge.overlay(wanted);
};

const accountChip = (state: ShellState) => {
  const label = state.email ?? 'guest';
  const avatar = el('span', { class: `avatar${state.email ? '' : ' guest'}`, text: label[0] });
  const button = el('button', { class: 'chip', title: label, on: run(() => bridge.menu(MenuState.Open)) }, avatar);
  button.setAttribute('aria-label', label);
  return button;
};

const menuRow = (label: string, on: () => void, hint = '') => el('button', { class: 'row', on }, el('span', { text: label }), el('span', { class: 'hint', text: hint }));

const shortcuts = () => platformRow(bridge.platform).shortcuts;

const UPDATE_HINTS: Record<UpdateState, string> = {
  [UpdateState.Idle]: '',
  [UpdateState.Checking]: 'checking…',
  [UpdateState.Downloading]: 'downloading…',
  [UpdateState.Available]: 'available',
  [UpdateState.Ready]: 'ready',
  [UpdateState.UpToDate]: 'up to date',
  [UpdateState.Failed]: 'failed'
};

const updateHint = (state: ShellState) => UPDATE_HINTS[state.update.state];

const updatePill = (state: ShellState) =>
  state.update.state === UpdateState.Ready ? [el('button', { class: 'update-pill', title: state.update.message, on: run(() => bridge.installUpdate()) }, el('span', { class: 'dot ready' }), el('span', { text: 'update ready · restart' }))] : [];

const dismissedNotices = new Set<string>();

const NOTICE_ACTIONS: Record<NoticeAction, (info: UpdateInfo) => void> = {
  [NoticeAction.Restart]: () => void bridge.installUpdate(),
  [NoticeAction.Update]: () => void bridge.installUpdate(),
  [NoticeAction.Retry]: () => void bridge.checkUpdates(),
  [NoticeAction.Later]: (info) => {
    dismissedNotices.add(noticeKey(info));
    renderNotice(info);
  }
};

const NOTICE_PILL: Record<NoticeAction, string> = {
  [NoticeAction.Restart]: 'primary small',
  [NoticeAction.Update]: 'primary small',
  [NoticeAction.Retry]: 'outline small',
  [NoticeAction.Later]: 'outline small'
};

const renderNotice = (info: UpdateInfo) => {
  document.querySelector('.update-notice')?.remove();
  const notice = noticeFor(info, dismissedNotices);
  if (!notice) {
    return;
  }
  const actions = notice.actions.map((action) => pill(action, NOTICE_PILL[action], () => NOTICE_ACTIONS[action](info)));
  document.body.append(el('div', { class: `update-notice${notice.quiet ? ' quiet' : ''}`, role: 'status' }, el('div', { class: 'copy' }, el('div', { class: 'title', text: notice.title }), el('div', { class: 'body', text: notice.body })), el('div', { class: 'actions' }, ...actions)));
};

const INVITE_TEXT = 'Create a free account to keep your recent projects and get new templates';

const invitePill = (state: ShellState) =>
  state.invite
    ? [el('div', { class: 'invite' }, el('span', { class: 'text', text: INVITE_TEXT, title: INVITE_TEXT }), pill('sign in', 'primary small', run(() => bridge.signIn())), pill('later', 'outline small', run(() => bridge.dismissInvite())))]
    : [];

const accountMenu = (state: ShellState) => {
  const label = accountMenuText(state.email);
  const who = el('div', { class: 'who' }, el('span', { class: `avatar${state.email ? '' : ' guest'}`, text: (state.email ?? 'guest')[0] }), el('span', { class: 'label', text: label }));
  const account = state.email ? menuRow('account settings', run(() => bridge.openLink(Link.Account)), '↗') : el('button', { class: 'pill primary small signin', text: 'sign in', on: run(() => bridge.signIn()) });
  const githubRow = state.email ? githubRowOf(state.github) : null;
  const rows = [
    who,
    account,
    ...(githubRow ? [menuRow(githubRow, run(() => bridge.openLink(Link.Github)), '↗')] : []),
    menuRow('settings', () => bridge.openSettings(), shortcuts().settings),
    menuRow('check for updates', run(() => bridge.checkUpdates()), updateHint(state)),
    menuRow('docs', run(() => bridge.openLink(Link.Docs)), '↗'),
    menuRow('community', run(() => bridge.openLink(Link.Community)), '↗'),
    el('div', { class: 'divider' }),
    ...(state.email ? [menuRow('sign out', run(() => bridge.signOut()))] : []),
    menuRow('quit feega', run(() => bridge.quit()), shortcuts().quit)
  ];
  return el('div', { class: inChatLayout(state.editor) ? 'menu by-face' : 'menu' }, ...rows);
};

const switchEl = (on: boolean, change: (next: boolean) => void) => {
  const knob = el('span', { class: 'knob' });
  const node = el('button', { class: `switch${on ? ' on' : ''}`, on: () => change(!on) }, knob);
  node.setAttribute('role', 'switch');
  node.setAttribute('aria-checked', String(on));
  return node;
};

const settingRow = (title: string, hint: string, control: HTMLElement) => el('div', { class: 'setting' }, el('div', {}, el('div', { class: 'title', text: title }), el('div', { class: 'desc', text: hint })), control);

const portControl = (editorPort: number) => {
  const custom = editorPort > 0;
  const input = el('input', { class: `port${custom ? '' : ' hidden'}` }) as HTMLInputElement;
  input.type = 'number';
  input.min = String(PORT_MIN);
  input.max = String(PORT_MAX);
  input.value = custom ? String(editorPort) : String(DEFAULT_CUSTOM_PORT);
  input.addEventListener('change', () => void bridge.setPreferences({ editorPort: Math.min(PORT_MAX, Math.max(PORT_MIN, Number(input.value) || DEFAULT_CUSTOM_PORT)) }));
  input.addEventListener('keydown', (event) => event.stopPropagation());
  const auto = el('button', { class: `seg${custom ? '' : ' on'}`, text: 'auto', on: run(() => bridge.setPreferences({ editorPort: AUTO_PORT })) });
  const own = el('button', { class: `seg${custom ? ' on' : ''}`, text: 'custom', on: run(() => bridge.setPreferences({ editorPort: DEFAULT_CUSTOM_PORT })) });
  return el('div', { class: 'port-control' }, input, el('div', { class: 'segmented' }, auto, own));
};

const editorControl = (row: SettingRow, value: SettingValue): HTMLElement => {
  const change = (next: SettingValue) => void bridge.setEditorSetting(row.key, next);
  const kind = controlOf(row);
  if (kind === Control.Switch) {
    return switchEl(Boolean(value), change);
  }
  if (kind === Control.Select) {
    const select = el('select', { class: 'choice' }) as HTMLSelectElement;
    select.append(...(row.choices ?? []).map((choice) => new Option(choice.label, choice.value, false, choice.value === String(value))));
    select.addEventListener('change', () => change(select.value));
    return select;
  }
  const input = el('input', { class: 'text-field' }) as HTMLInputElement;
  input.value = String(value);
  input.placeholder = 'auto';
  input.addEventListener('change', () => change(input.value));
  input.addEventListener('keydown', (event) => event.stopPropagation());
  return input;
};

const group = (name: string, ...rows: HTMLElement[]) => el('section', { class: 'group' }, el('h2', { class: 'group-title', text: name.toLowerCase() }), el('div', { class: 'panel' }, ...rows));

const teamControl = (state: ShellState, current: string) => {
  const select = el('select', { class: 'choice' }) as HTMLSelectElement;
  select.append(...state.teams.map((team) => new Option(team.name, team.id, false, team.id === current)));
  select.addEventListener('change', () => void bridge.chooseTeam(select.value));
  return select;
};

const teamGroup = (state: ShellState) => {
  const menu = teamMenuOf(state.teams);
  if (!state.email || !menu) {
    return [];
  }
  const current = menu.switchable ? teamControl(state, menu.current.id) : el('span', { class: 'desc', text: menu.current.name });
  return [group('Team', settingRow('team', 'the team your projects and sharing belong to.', current), settingRow('manage team', 'invite people, set roles and see the plan in the web app.', pill('manage', 'outline small', run(() => bridge.manageTeam()))))];
};

const githubGroup = (state: ShellState) => {
  const row = state.email ? githubRowOf(state.github) : null;
  if (!row) {
    return [];
  }
  return [group('GitHub', settingRow('account', 'connect once, and Cloud, the editor and MCP all use it.', el('span', { class: 'desc', text: row })), settingRow('manage github', 'connect, refresh or disconnect in the web app.', pill('open', 'outline small', run(() => bridge.openLink(Link.Github)))))];
};

const settingsPanel = (state: ShellState) => {
  const { editorPort, reopenOnLaunch, automaticUpdates, cloud } = state.preferences;
  const app = group(
    'App',
    settingRow('editor port', 'port of the first editor. more tabs take the next free one.', portControl(editorPort)),
    settingRow('open last projects on launch', 'reopen the folders that were open when you quit.', switchEl(reopenOnLaunch, (next) => void bridge.setPreferences({ reopenOnLaunch: next }))),
    settingRow('automatic updates', 'check for a new version on launch and every few hours.', switchEl(automaticUpdates, (next) => void bridge.setPreferences({ automaticUpdates: next }))),
    settingRow('Feega Cloud (beta)', 'share and comment through Feega Cloud. applies to editors opened from now on.', switchEl(cloud, (next) => void bridge.setPreferences({ cloud: next })))
  );
  const editor = groupedSettings().map(({ group: name, rows }) => group(name, ...rows.map((row) => settingRow(row.label, row.hint, editorControl(row, state.editor[row.key])))));
  return el('div', { class: 'groups' }, ...teamGroup(state), ...githubGroup(state), app, ...editor);
};

const settingsView = (state: ShellState): View => ({
  key: 'settings',
  build: () => el('div', { class: 'dash' }, el('div', { class: 'dash-head' }, el('div', {}, el('p', { class: 'kicker', text: 'feega desktop' }), el('h1', { class: 'display page-title', text: 'settings' })), pill('done', 'primary', () => showRoute(Route.Home))), settingsPanel(state)),
  patch: (root) => {
    const typing = root.querySelector('input:focus, select:focus');
    if (!typing) {
      root.querySelector('.groups')?.replaceWith(settingsPanel(state));
    }
  }
});

const renderBar = (state: ShellState) => {
  const known = rendered;
  rendered = new Set(state.tabs.flatMap((t) => [t.id, ...t.views.map((v) => `${t.id}/${v.id}`)]));
  const atMarket = route === Route.Marketplace && state.active === null;
  const home = el('button', { class: `home${state.active === null && !atMarket ? ' on' : ''}`, html: ICON_HOME, title: 'home', on: goHome });
  home.setAttribute('aria-label', 'Home');
  const market = el('button', { class: `market${atMarket ? ' on' : ''}`, html: BAG, title: 'marketplace', on: goMarketplace });
  const add = el('button', { class: 'add', html: PLUS, title: 'new project or open folder', on: run(() => bridge.activate(null)) });
  bar.replaceChildren(home, market, ...state.tabs.flatMap((tab) => tabChips(tab, tab.id === state.active, known)), add, el('span', { class: 'grow' }), ...invitePill(state), ...updatePill(state), accountChip(state));
  renderNotice(state.update);
};

const PROJECT_REFRESH_MS = 60_000;
let shelf = Shelf.Plugins;
let collection: CollectionChoice = ANY_COLLECTION;

const LISTINGS = libraryListings(library.items, library.pages);

const COLLECTION_CHOICES = collectionChoices(LISTINGS);

const SHELVES: Record<Shelf, { items: () => readonly MarketItem[]; lead: string; collections: readonly CollectionOption[] }> = {
  [Shelf.Plugins]: { items: () => MARKETPLACE_PLUGINS, lead: 'plugins that add tools to the editor. install them from the plugins panel inside a project.', collections: [] },
  [Shelf.Components]: { items: () => componentItems(LISTINGS, collection), lead: 'pages, sections, components and app screens. add them from the library panel inside a project.', collections: COLLECTION_CHOICES }
};

const liveButton = (url: string) => {
  const button = el('button', { class: 'market-live', text: 'see live', on: run(() => bridge.openUrl(url)) });
  button.addEventListener('click', (event) => event.stopPropagation());
  return button;
};

const marketCard = (item: MarketItem) =>
  el(
    'div',
    { class: 'market-card', on: () => openDetail(item.id) },
    el('div', { class: 'market-art', html: item.art }, ...(item.live ? [liveButton(item.live)] : [])),
    el('div', { class: 'market-meta' }, el('div', {}, el('div', { class: 'name', text: item.name }), el('div', { class: 'hint', text: item.byline })), el('span', { class: 'market-price', text: item.tier }))
  );

const shelfTab = (one: Shelf) => el('button', { class: one === shelf ? 'on' : '', text: one, on: () => ((shelf = one), lastState && render(lastState)) });

const collectionSelect = (options: readonly CollectionOption[]): HTMLElement[] => {
  if (options.length === 0) {
    return [];
  }

  const select = el('select', { class: 'choice market-collections', title: 'Collection' }) as HTMLSelectElement;
  select.setAttribute('aria-label', 'Collection');
  select.append(...options.map((one) => new Option(`${one.label.toLowerCase()} (${one.count})`, one.id, false, one.id === collection)));
  select.addEventListener('change', () => ((collection = select.value as CollectionChoice), lastState && render(lastState)));
  return [select];
};

const marketGrid = () =>
  el(
    'div',
    { class: 'dash' },
    el('div', { class: 'dash-head' }, el('div', {}, el('p', { class: 'kicker', text: 'feega desktop' }), el('h1', { class: 'display page-title', text: 'marketplace' }), el('p', { class: 'market-lead', text: SHELVES[shelf].lead }))),
    el('div', { class: 'market-tabs' }, ...Object.values(Shelf).map(shelfTab)),
    ...collectionSelect(SHELVES[shelf].collections),
    el('div', { class: 'market-grid' }, ...SHELVES[shelf].items().map(marketCard))
  );

let openItem: string | null = null;
let device = Device.Desktop;
let previewTheme = PreviewTheme.Dark;
let useNote = '';

const refresh = () => lastState && render(lastState);


const openDetail = (id: string | null) => {
  openItem = id;
  useNote = '';
  refresh();
};

const DEVICE_ICON: Record<Device, string> = {
  [Device.Desktop]: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  [Device.Tablet]: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M11 18h2"/>',
  [Device.Mobile]: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'
};

const THEME_ICON: Record<PreviewTheme, string> = {
  [PreviewTheme.Light]: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  [PreviewTheme.Dark]: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>'
};

const iconSvg = (paths: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

const choiceChip = (label: string, icon: string, on: boolean, pick: () => void) => {
  const chip = el('button', { class: on ? 'on' : '', html: iconSvg(icon), title: label, on: () => (pick(), refresh()) });
  chip.setAttribute('aria-label', label);
  chip.setAttribute('aria-pressed', String(on));
  return chip;
};

const PREVIEW_HEIGHT = 560;

const fitFrame = (box: HTMLElement, frame: HTMLIFrameElement) => {
  const width = DEVICE_WIDTH[device];
  let content = 0;
  const fit = () => {
    const scale = Math.min(1, box.clientWidth / width);
    const height = content > 0 ? fittedHeight(content * scale, PREVIEW_HEIGHT) : PREVIEW_HEIGHT;
    box.style.height = `${height}px`;
    frame.style.width = `${width}px`;
    frame.style.height = `${PREVIEW_HEIGHT / scale}px`;
    frame.style.transform = `scale(${scale})`;
    frame.style.left = `${Math.max(0, (box.clientWidth - width * scale) / 2)}px`;
  };
  const sized = (event: MessageEvent) => {
    if (!frame.isConnected) {
      window.removeEventListener('message', sized);
      return;
    }
    const size = previewSize(event.data);
    if (event.source !== frame.contentWindow || !size) {
      return;
    }
    content = size.height;
    box.style.background = size.background;
    fit();
  };
  window.addEventListener('message', sized);
  new ResizeObserver(fit).observe(box);
};

const livePreview = (live: string) => {
  const frame = el('iframe', { title: 'live preview' }) as HTMLIFrameElement;
  frame.src = previewSrc(live, previewTheme);
  const box = el('div', { class: 'detail-frame' }, frame);
  fitFrame(box, frame);
  const devices = Object.values(Device).map((one) => choiceChip(`${one} · ${DEVICE_WIDTH[one]}px`, DEVICE_ICON[one], one === device, () => (device = one)));
  const themes = Object.values(PreviewTheme).map((one) => choiceChip(one, THEME_ICON[one], one === previewTheme, () => (previewTheme = one)));
  return el(
    'div',
    { class: 'detail-preview' },
    el('div', { class: 'detail-tools' }, el('div', { class: 'chips' }, ...devices), el('span', { class: 'hint', text: `${DEVICE_WIDTH[device]}px` }), el('div', { class: 'chips' }, ...themes), el('button', { class: 'detail-link', text: 'open full screen', on: run(() => bridge.openUrl(previewSrc(live, previewTheme))) })),
    box
  );
};

const previewSection = (item: MarketItem) => (item.live ? livePreview(item.live) : el('div', { class: 'detail-shot market-art', html: item.art }));

const doesSection = (item: MarketItem) => el('div', { class: 'detail-does' }, el('h2', { text: 'what it does' }), ...item.does.map((line) => el('p', { text: line })));

const USE_COPY: Record<DetailKind, { label: string; next: string }> = {
  [DetailKind.Component]: { label: 'use in a project', next: 'in the editor, open add, then library, and insert it.' },
  [DetailKind.Page]: { label: 'use in a project', next: 'in the editor, open add, then library, and insert it.' },
  [DetailKind.Plugin]: { label: 'install in a project', next: 'in the editor, open the plugins panel and enable it.' }
};

const NEEDS_PROJECT = 'open a project first: ';

const useItem = async (item: MarketItem) => {
  const tabs = lastState?.tabs ?? [];
  if (useStateOf(tabs.length) === UseState.NeedsProject) {
    useNote = NEEDS_PROJECT + USE_COPY[item.kind].next;
    refresh();
    return;
  }

  await bridge.pickView(tabs[0].id, ViewKind.Editor);
};

const useSection = (item: MarketItem) =>
  el(
    'div',
    { class: 'detail-use' },
    pill(USE_COPY[item.kind].label, 'primary', run(() => useItem(item))),
    pill('open page', 'outline', run(() => bridge.openUrl(item.url))),
    el('p', { class: 'hint', text: useNote || USE_COPY[item.kind].next })
  );

const SECTION_VIEW: Record<DetailSection, (item: MarketItem) => HTMLElement> = {
  [DetailSection.Use]: useSection,
  [DetailSection.Preview]: previewSection,
  [DetailSection.Does]: doesSection
};

const detailByline = (item: MarketItem) => [item.byline, item.collection].filter(Boolean).join(' · ');

const marketDetail = (item: MarketItem) =>
  el(
    'div',
    { class: `dash market-detail ${item.kind}` },
    el('button', { class: 'detail-back', text: '← marketplace', on: () => openDetail(null) }),
    el(
      'div',
      { class: 'detail-head' },
      ...(item.kind === DetailKind.Plugin ? [el('div', { class: 'detail-icon', html: item.art })] : []),
      el('div', {}, el('h1', { class: 'display page-title', text: item.name.toLowerCase() }), el('p', { class: 'hint', text: detailByline(item) })),
      el('span', { class: 'market-price', text: item.tier })
    ),
    el('p', { class: 'market-lead', text: item.description }),
    ...DETAIL_SECTIONS[item.kind].map((section) => SECTION_VIEW[section](item))
  );

const marketplaceView = (): View => {
  const item = findItem(SHELVES[shelf].items(), openItem);
  return { key: `${marketKey(shelf, collection, item?.id ?? null)}-${device}-${previewTheme}-${useNote}`, build: () => (item ? marketDetail(item) : marketGrid()) };
};

const STEP_TEXT: Record<Step, string> = {
  [Step.Files]: 'writing the project',
  [Step.Plugin]: 'connecting feega to the source',
  [Step.Install]: 'installing packages',
  [Step.Done]: 'opening the editor'
};

const draft = emptyDraft();

const rerender = () => {
  shownKey = '';
  if (lastState) {
    render(lastState);
  }
};

const homeHost = desktopHost(bridge, bridge.platform);
applyChrome(document.documentElement.style, homeHost);
const homeNav = { newProject: () => showRoute(Route.NewProject), home: () => showRoute(Route.Home) };
const homeOptions = { kicker: 'feega desktop', lead: null, folder: FolderEntry.Native, actions: HeadActions.Hidden };
const homeModel = (state: ShellState) => ({ rows: state.home, documents: state.documents });

const GO: Record<NavItem, () => void> = {
  [NavItem.Projects]: () => showRoute(Route.Home),
  [NavItem.Team]: () => showRoute(Route.Team),
  [NavItem.Settings]: () => showRoute(Route.Settings),
  [NavItem.Studios]: () => void bridge.openLink(Link.Studios),
  [NavItem.Machines]: () => void bridge.openLink(Link.Machines),
  [NavItem.Links]: () => void bridge.openLink(Link.Links)
};

const shellDeps = {
  go: (item: NavItem) => GO[item](),
  team: bridge,
  billing: () => bridge.openLink(Link.Billing),
  signOut: () => bridge.signOut()
};

const inShell = (state: ShellState, view: View, active: NavItem): View => shellView(state, view, active, shellDeps);

const dashboardView = (state: ShellState): View => inShell(state, homeDashboard(homeModel(state), homeHost, homeNav, homeOptions), NavItem.Projects);

let legacyForm = false;
let flow: Flow | null = null;

const portsOf = () => hostPorts(bridge.newProject);

const flowOf = (state: ShellState): Flow => {
  flow ??= createFlow({
    askScreen: inChatLayout(state.editor) ? AskScreen.Calm : AskScreen.Form,
    documents: state.documents,
    slowMs: slowMs(),
    importer: designImporter((file) => bridge.designRead(file)),
    ...portsOf(),
    pickFolder: () => bridge.pickParent(),
    connect: async () => undefined,
    useTemplate: (template) => {
      draft.template = template;
      legacyForm = true;
      rerender();
    },
    leave: () => {
      flow = null;
      showRoute(Route.Home);
    }
  });

  return flow;
};

const legacyNewProjectView = (state: ShellState): View => inShell(state, homeNewProject(homeModel(state), homeHost, homeNav, homeOptions, draft, rerender), NavItem.Projects);

const newFlowOn = (state: ShellState | null) => newProjectFlowOn() || (state !== null && inChatLayout(state.editor));

let announcedFlow: boolean | null = null;

const announceFlow = (state: ShellState) => {
  const on = newFlowOn(state);
  if (on !== announcedFlow) {
    announcedFlow = on;
    bridge.newAppSwitch(on);
  }
};

const newProjectView = (state: ShellState): View => {
  if (!newFlowOn(state) || legacyForm) {
    return legacyNewProjectView(state);
  }
  const flow = flowOf(state);

  return inChatLayout(state.editor) ? productView(state, launchPorts, flow, flow.view()) : inShell(state, flow.view(), NavItem.Projects);
};

const teamView = (state: ShellState): View => inShell(state, { key: 'team', build: () => teamPage(state, bridge) }, NavItem.Team);

const creatingView = (state: ShellState): View => ({
  key: 'creating',
  build: () => {
    const project = state.project!;
    return el('div', { class: 'screen' }, art('start', 8, 'float'), el('h1', { class: 'display load-name', text: project.name }), el('div', { class: 'track' }), el('div', { class: 'line', text: STEP_TEXT[project.step as Step] ?? project.step }), el('div', { class: 'line sub', text: project.line }));
  },
  patch: (root) => {
    const lines = root.querySelectorAll('.line');
    lines[0].textContent = STEP_TEXT[(state.project?.step ?? '') as Step] ?? '';
    lines[1].textContent = state.project?.line ?? '';
  }
});

const projectFailedView = (state: ShellState): View => ({
  key: 'project-failed',
  build: () =>
    el('div', { class: 'screen' }, art('help', 8), el('div', { class: 'err-title' }, el('span', { class: 'dot failed' }), el('span', { text: 'could not create the project' })), el('h1', { class: 'display load-name', text: state.project!.name }), el('p', { class: 'err-msg', text: state.project!.error }), el('div', { class: 'actions' }, pill('back', 'primary', run(async () => (await bridge.clearProject(), showRoute(Route.NewProject))))))
});

const nodeView = (state: ShellState): View => ({
  key: `node:${state.node.message}`,
  build: () =>
    el('div', { class: 'screen' }, art('help', 8), el('div', { class: 'err-title' }, el('span', { class: 'dot failed' }), el('span', { text: 'node.js needed' })), el('h1', { class: 'display load-name', text: 'install node.js' }), el('p', { class: 'err-msg', text: state.node.message }), el('div', { class: 'actions' }, pill('install node.js', 'primary', run(() => bridge.openLink(Link.Node))), pill('check again', 'outline', run(() => bridge.checkNode()))))
});

const checkingView: View = { key: 'checking', build: () => el('div', { class: 'screen' }, art('start', 8, 'float'), el('div', { class: 'track' }), el('div', { class: 'line', text: 'checking node.js' })) };

const loadingView = (tab: TabInfo): View => ({
  key: `loading:${tab.id}`,
  build: () => el('div', { class: 'screen' }, art('start', 8, 'float'), el('h1', { class: 'display load-name', text: tab.name }), el('div', { class: 'track' }), el('div', { class: 'line', text: tab.message })),
  patch: (root) => {
    const line = root.querySelector('.line');
    if (line) {
      line.textContent = tab.message;
    }
  }
});

const failedView = (tab: TabInfo): View => ({
  key: `failed:${tab.id}`,
  build: () => {
    const log = el('details', {}, el('summary', { text: 'show log' }), el('pre', { text: tab.log.join('\n') || tab.message }));
    return el(
      'div',
      { class: 'screen' },
      art('help', 8),
      el('div', { class: 'err-title' }, el('span', { class: 'dot failed' }), el('span', { text: 'could not start' })),
      el('h1', { class: 'display load-name', text: tab.name }),
      el('p', { class: 'err-msg', text: explain(tab) }),
      el('div', { class: 'actions' }, pill('retry', 'primary', run(() => bridge.retryTab(tab.id))), pill('close', 'outline', run(() => bridge.closeTab(tab.id)))),
      log
    );
  }
});

const TAB_VIEWS: Record<TabStatus, (tab: TabInfo) => View> = {
  [TabStatus.Starting]: loadingView,
  [TabStatus.Failed]: failedView,
  [TabStatus.Ready]: (tab) => ({ key: `ready:${tab.id}`, build: () => el('div') })
};

const launchPorts: LaunchPorts = {
  pickFolder: () => void bridge.pickFolder(),
  openDir: (dir) => void bridge.openDir(dir, undefined, takeThread()),
  newApp: () => showRoute(Route.NewProject),
  importDesign: (source) => {
    flowOf(lastState!).pick(source);
    showRoute(Route.NewProject);
  },
  signIn: () => void bridge.signIn(),
  cloud: () => void bridge.openLink(Link.Studios),
  retry: (tab) => void bridge.retryTab(tab),
  close: (tab) => void bridge.closeTab(tab),
  installNode: () => void bridge.openLink(Link.Node),
  checkNode: () => void bridge.checkNode(),
  queueAsk: (tab, text) => void bridge.queueAsk(tab, text),
  forget: (dir) => void bridge.forgetRecent(dir),
  leave: () => {
    flow = null;
    takeThread();
    showRoute(Route.Home);
  },
  connectFigma: async () => {
    const answer = await bridge.designConnect();
    if (answer.kind === 'signed-out') {
      await bridge.signIn();
    }
  },
  holdNewAsk: (text) => void bridge.holdNewAsk(text),
  threadNow: (lines) => void bridge.threadNow(lines),
  chooseAgent: (id) => void bridge.chooseAgent(id),
  signInAgent: () => bridge.signInAgent(),
  askAgent: (text, brief) => bridge.askAgent(text, brief),
  act: {
    pickFolder: () => void bridge.pickFolder(),
    openDir: (dir, follow) => void bridge.openDir(dir, follow, takeThread()),
    switchTab: (tab, follow) => {
      takeThread();
      follow && void bridge.queueAsk(tab, follow);
      void bridge.activate(tab);
    },
    newProduct: (idea) => {
      flowOf(lastState!).start(idea);
      showRoute(Route.NewProject);
    },
    importDesign: (source, link) => {
      flowOf(lastState!).pick(source, link);
      showRoute(Route.NewProject);
    },
    clone: (url) => void bridge.cloneRepo(url),
    settings: () => showRoute(Route.Settings),
    signIn: () => void bridge.signIn(),
    checkUpdates: () => void bridge.checkUpdates(),
    cloud: () => void bridge.openLink(Link.Studios)
  },
  switchTab: (tab) => void bridge.activate(tab),
  home: () => ((homeWanted = true), void bridge.activate(null)),
  account: () => void bridge.menu(MenuState.Open),
  signOut: () => void bridge.signOut(),
  newProduct: (text) => {
    flowOf(lastState!).start(text);
    showRoute(Route.NewProject);
  }
};

const inLaunchShell = (state: ShellState) => {
  const tab = state.tabs.find((t) => t.id === state.active);

  return inChatLayout(state.editor) && route === Route.Home && !state.project && !(tab && tab.status === TabStatus.Ready);
};

const viewOf = (state: ShellState): View => {
  if (inLaunchShell(state)) {
    return launchView(state, launchPorts);
  }
  if (state.node.status === NodeStatus.Problem) {
    return nodeView(state);
  }
  if (state.project) {
    return state.project.error ? projectFailedView(state) : creatingView(state);
  }
  if (route === Route.Settings) {
    return inShell(state, settingsView(state), NavItem.Settings);
  }
  const tab = state.tabs.find((t) => t.id === state.active);
  if (tab) {
    return tab.status === TabStatus.Ready && inChatLayout(state.editor) ? projectRail(state, launchPorts) : TAB_VIEWS[tab.status](tab);
  }
  if (state.node.status === NodeStatus.Checking && state.tabs.length === 0) {
    return checkingView;
  }
  if (route === Route.Marketplace) {
    return marketplaceView();
  }
  if (route === Route.Team) {
    return teamView(state);
  }
  if (route === Route.NewProject) {
    return newProjectView(state);
  }

  return inChatLayout(state.editor) ? launchView(state, launchPorts) : dashboardView(state);
};

const renderMain = (state: ShellState) => {
  const view = viewOf(state);
  const current = main.firstElementChild as HTMLElement | null;
  if (current && view.key === shownKey && view.patch) {
    view.patch(current);
    return;
  }
  const root = view.build();
  if (view.key !== shownKey) {
    root.classList.add('enter');
  }
  shownKey = view.key;
  main.replaceChildren(root);
};

let lastTab: string | null = null;
let homeWanted = false;

const stripOf = (state: ShellState, chat: boolean) => {
  document.getElementById('strip')?.remove();
  main.classList.remove('with-strip');
  const projectOpen = route === Route.Home && state.tabs.some((tab) => tab.id === state.active && tab.status === TabStatus.Ready);
  if (!chat || projectOpen) {
    return;
  }
  const away = route !== Route.Home && route !== Route.NewProject;
  const back = el('button', { class: 'back', text: '‹  back', on: () => (showRoute(Route.Home), lastTab && void bridge.activate(lastTab)) });
  const strip = el('div', {}, ...(away ? [back] : []));
  strip.id = 'strip';
  document.body.append(strip);
  main.classList.toggle('with-strip', away);
};

function render(state: ShellState) {
  lastState = state;
  announceFlow(state);
  const chat = inChatLayout(state.editor);
  document.documentElement.classList.toggle('chat-frame', chat);
  document.documentElement.classList.toggle('full-screen', state.fullScreen);
  state.active && (lastTab = state.active);
  state.active && (homeWanted = false);
  stripOf(state, chat);
  if (chat && route === Route.Home && state.active === null && state.tabs.length > 0 && !state.project && !homeWanted) {
    void bridge.activate(lastTab && state.tabs.some((t) => t.id === lastTab) ? lastTab : state.tabs[0].id);
  }
  applyChrome(document.documentElement.style, { titlebarInset: barInset(homeHost, state.fullScreen) });
  syncOverlay();
  renderBar(state);
  renderMain(state);
}

const shellKeys = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    if (route === Route.Settings) {
      showRoute(Route.Home);
    }
    if (route === Route.Marketplace && openItem) {
      openDetail(null);
    }
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key === ',') {
    showRoute(Route.Settings);
  }
};

const nextPaint = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

const closeMenu = async () => {
  document.body.replaceChildren();
  await nextPaint();
  await bridge.menu(MenuState.Closed);
};

const dismisses = (target: HTMLElement) => !target.closest('.menu') || target.closest('button') !== null;

const renderMenu = (state: ShellState) => document.body.replaceChildren(accountMenu(state));

const startMenuLayer = () => {
  document.documentElement.classList.add('menu-layer');
  document.addEventListener('click', (event) => {
    if (dismisses(event.target as HTMLElement)) {
      void closeMenu();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      void closeMenu();
    }
  });
  bridge.onState(renderMenu);
};

const homeVisible = () => !document.hidden && route === Route.Home && lastState?.active === null && lastState.email !== null;

const startShell = () => {
  setInterval(() => homeVisible() && void bridge.refreshProjects(), PROJECT_REFRESH_MS);
  document.addEventListener('keydown', shellKeys);
  bridge.onSettings(() => showRoute(Route.Settings));
  bridge.onRoute((next) => next === Route.Marketplace && showRoute(Route.Marketplace));
  bridge.onState(render);
  void bridge.state().then(render);
};

if (location.hash === `#${MENU_HASH}`) {
  startMenuLayer();
} else {
  startShell();
}
