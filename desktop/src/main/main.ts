import { BrowserWindow, Notification, WebContentsView, app, clipboard, dialog, ipcMain, nativeImage, nativeTheme, session, shell, type IpcMainInvokeEvent } from 'electron';
import type { Alert } from '../../../inspect/src/host/ai/agent-alert';
import { desktopAlerts } from './alerts';
import { pageShot, pageShotAskOf, pageSnap, pageSnapAskOf } from './page-shot';
import { saveFile, savePng } from './save-png';
import { dockBadge } from './dock-badge';
import { Act, type Item } from './tray-model';
import { wakeTray } from './tray';
import { proposalAlerts } from './proposal-alerts';
import { NOT_OPENED_HERE, knownProposal, proposalTargetOf, type ProposalTarget } from '../../../inspect/src/host/wake/proposal-link';
import { wakeSettingsWindow } from './wake-window';
import { changeSettings, discardProposal, wakeView } from './wake-data';
import { desktopReport, fileNudgeRecords } from './desktop-report';
import type { ReportSummary } from '../../../inspect/src/host/report-nudge';
import { SettingKey } from '../../../inspect/src/settings';
import { existsSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { homedir, hostname } from 'node:os';
import { basename, join, parse, resolve } from 'node:path';
import { accountStore } from './account';
import { CLOUD_BASE, cloudApi } from '../../../inspect/src/host/cloud-api';
import { githubHost, type GithubMenu } from '../../../inspect/src/host/github-account';
import { teamApi, type TeamRequest } from './team-api';
import { teamsHost } from '../../../inspect/src/host/teams-host';
import type { Team } from '../../../inspect/src/host/teams';
import { SCHEME, acceptDeepLink, linkOfArgv, openRequestOf, type OpenRequest } from './deep-link';
import { acpAgents } from '../../../inspect/src/host/ai/acp-agents';
import { machineEnv } from '../../../inspect/src/host/agents';
import { LINKS } from './links';
import { shellUrlAllowed } from './shell-links';
import type { SignInProvider } from '../../../inspect/src/messages';
import { fileOnboardingStore } from '../../../inspect/src/host/onboarding';
import { installMenu } from './menu';
import { applyLayerBorders, drawWithoutWaiting, startDiagnostics } from './diagnostics';
import { pidFile } from './pid-file';
import { frameworkOf } from './project-info';
import { editorSettings, editorSettingsPath } from './editor-settings';
import { inviteWanted, settingsStore } from './store';
import type { SettingValue } from '../../../inspect/src/settings';
import { CHROME_HEIGHT, tabHost } from './tabs';
import { Front, roomFrom } from './one-shell';
import { chatLayoutOn, deskChats, deskState, homeView } from './desk';
import { placeService } from './place';
import { chatWatch } from './chat-watch';
import { editorSource } from './editor-recents';
import { DeskAct, MenuPart, ProjectKind, type DeskSummary, type DeskTabAsk, type DeskTabs } from '../../../inspect/src/webview/project-menu';
import { emptyRail } from '../../../inspect/src/webview/chat-groups';
import { railOf } from '../../../inspect/src/webview/rail-sync';
import { openComputerLine } from '../../../inspect/src/host/peer/computer-link';
import { feegaHome } from '../../../inspect/src/host/feega-home';
import { hostFiles } from '../../../npx/src/host/files';
import { httpAccountComputers } from './account-computers';
import { inboxDesk } from './inbox-desk';
import { sharedSidebar } from './shared-sidebar';
import { railDesk, seedRail } from './desk-rail';
import { sidebarNews } from './sidebar-news';
import { filterOn, joinFilter, leaveFilter, replaceKey, type FilterProject, type ProjectFilterState } from '../../../inspect/src/webview/project-filter';
import { applyFilterAct, frontOf, recoverProjectFilter, type FrontTarget } from './desk-filter';
import { stateChanged, stateText, tabRequests } from './desk-tabs';
import { arrivalOf } from './arrival';
import { stageStore } from './stage-store';
import type { CarriedDraft } from '../../../inspect/src/webview/carried-draft';
import type { Line, OpenAnswer } from '../../../inspect/src/webview/home/home-bridge';
import { reopenPlan } from './last-session';
import { keepOriginsApart } from './agent-cluster';
import { firstLaunchWanted } from './first-project';
import { Launch, launchCandidates, launchPlan } from './first-launch';
import { diskTree } from './app-tree';
import { MENU_HASH, MenuState, menuLayer } from './menu-layer';
import { CheckMode, updateController } from './updates/controller';
import pkg from '../../package.json';
import { CHAT_LIGHTS, CHAT_ROW_HEIGHT, chatChrome, chatTop, platformRow } from './platform';
import { syncFullScreen } from './full-screen-sync';
import type { TeamDetail } from './team-api';
import { Channel, NodeStatus, type Link, type NodeState, type Preferences, type ProjectState, type ShellState } from './types';
import { chatExists, dirKey, type AllChat } from '../../../inspect/src/host/chats/all-chats';
import { freeFolder } from '../../../inspect/src/host/ai/free-folder';
import { readLoginPath, runShell } from './login-path';
import { checkNode, runTool } from './node-check';
import { bundledDir, shippedDictation } from './cli-electron';
import { httpAccountProjects } from './account-projects';
import { OpenStep, requestStep } from './open-plan';
import { homeRows, type AccountProject } from './home-projects';
import { repoOfDir } from './local-repo';
import { execFile } from 'node:child_process';
import { projectCreator, type NewProjectAsk } from './project-creator';
import { agentNow } from './new-project/agent-default';
import { agentChoices, moreAgents } from './new-project/agent-link';
import { newProjectHost } from './new-project/host';
import { registerDesignRead } from './new-project/design-read';
import { cliEnv } from './cli-env';
import { catalogAt, nodePorts } from '../../../cli/lib/scaffold/node-ports';

const DEFAULT_SIZE = { width: 1440, height: 900 };
const MIN_SIZE = { minWidth: 900, minHeight: 600 };
const APP_NAME = 'Feega';
const FAILURE_LINES = 3;
const TRAY_ICON_SIZE = 18;
const RELOAD_CHOICE = 0;
const WAIT_CHOICE = 1;
const LAYER_CHECK_MS = 3000;
const PROPOSAL_POLL_MS = 5000;
const CHAT_PUSH_MS = 500;
const TRANSPARENT = '#00000000';
const WEBSITE = 'https://feega.app';
const ICON_PATH = join(__dirname, '..', 'build', 'icons', 'icon.png');

app.setName(APP_NAME);
applyLayerBorders(process.env);
drawWithoutWaiting();
const { log, toggleTrace } = startDiagnostics();

const ownsInstance = app.requestSingleInstanceLock();
if (!ownsInstance) {
  app.quit();
}

if (process.defaultApp && process.argv[1]) {
  app.setAsDefaultProtocolClient(SCHEME, process.execPath, [resolve(process.argv[1])]);
} else {
  app.setAsDefaultProtocolClient(SCHEME);
}

const queuedLinks: string[] = [];
let deliverLink: ((url: string) => void) | null = null;
const onLink = (url: string) => (deliverLink ? deliverLink(url) : queuedLinks.push(url));

app.on('open-url', (event, url) => {
  event.preventDefault();
  onLink(url);
});

app.on('second-instance', (_event, argv) => {
  const link = linkOfArgv(argv);
  if (link) {
    onLink(link);
  }
});
app.setAboutPanelOptions({ applicationName: APP_NAME, applicationVersion: pkg.version, copyright: 'Copyright 2026 Feega', website: WEBSITE, iconPath: ICON_PATH });

app.whenReady().then(() => {
  process.env.FEEGA_ORIGINS_TOGETHER || keepOriginsApart(session.defaultSession);
  nativeTheme.themeSource = 'dark';
  const icon = nativeImage.createFromPath(ICON_PATH);
  if (process.platform === 'darwin') {
    app.dock?.setIcon(icon);
  }
  process.env.FEEGA_DOCUMENTS && app.setPath('documents', process.env.FEEGA_DOCUMENTS);
  const userData = app.getPath('userData');
  const settings = settingsStore(userData);
  const agentHere = () => agentNow(settings.get(), process.env);
  const editor = editorSettings(editorSettingsPath(userData));
  if (settings.legacyTelemetryOff()) {
    editor.adoptTelemetryOff();
  }
  const account = accountStore(userData);
  const pids = pidFile(userData);
  pids.sweep();

  const window = new BrowserWindow({
    ...DEFAULT_SIZE,
    ...MIN_SIZE,
    ...platformRow(process.platform).chrome,
    ...(chatLayoutOn({ editor: editor.get() }) ? chatChrome(process.platform) : {}),
    title: APP_NAME,
    icon,
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true }
  });

  const fullScreen = syncFullScreen(window, () => (tabs.relayout(), publish()));
  let node: NodeState = { status: NodeStatus.Checking, message: '' };
  let project: ProjectState | null = null;
  let accountProjects: AccountProject[] | null = null;
  let teams: Team[] = [];
  let team: TeamDetail | null = null;
  let github: GithubMenu | null = null;
  const summaries = new Map<string, DeskSummary>();
  const tabAsks = tabRequests();
  const queuedAsks = new Map<string, string[]>();
  const askingTabs = new Set<string>();
  const chatTabs = new Set<string>();
  const followsByDir = new Map<string, string[]>();
  const pendingChats = new Map<string, string>();
  const heldForNew: string[] = [];
  const stages = stageStore(userData);
  const linesByDir = new Map<string, Line[]>();
  let threadOfNew: Line[] = [];
  let runtimeFound: () => void = () => undefined;
  const runtimeReady = new Promise<void>((resolve) => (runtimeFound = resolve));
  const chatNow = () => chatLayoutOn({ editor: editor.get() });
  let lastDesk = '';
  let restoring = false;
  let chatRows: AllChat[] = [];
  let localChatRows: AllChat[] = [];
  let shared: ReturnType<typeof sharedSidebar> | null = null;
  const inbox = inboxDesk({
    data: userData,
    email: () => account.email(),
    projects: () =>
      tabs.list().flatMap((tab) => {
        const items = summaries.get(tab.id)?.inbox;
        const key = items && dirKey(tab.dir);

        return key ? [{ key, name: tab.name, inbox: items }] : [];
      }),
    act: (key, ask) => {
      const tab = tabs.list().find((one) => dirKey(one.dir) === key);
      tab && tabs.send(tab.id, Channel.DeskInbox, JSON.stringify(ask));
    },
    say: (computer, message) => void shared?.say(computer, message),
    changed: () => publish()
  });
  const awayInbox = () => inbox.away(shared?.online() ?? []);
  let chatSig = '';
  let chatAt = 0;
  let chatTimer: ReturnType<typeof setTimeout> | undefined;
  const fetchProjects = httpAccountProjects({ base: CLOUD_BASE, token: account.token });
  const fetchComputers = httpAccountComputers({ base: CLOUD_BASE, token: account.token, ownId: async () => (await hostFiles(feegaHome()).read())?.id ?? null });

  const recentsWithRepo = () => settings.get().recents.map(({ dir, at }) => ({ dir, at, name: basename(dir), framework: frameworkOf(dir), repo: repoOfDir(dir) }));

  let usage: number | null = null;

  const editors = editorSource({ platform: process.platform, env: process.env, home: homedir(), isFolder: existsSync });

  const state = (): ShellState => ({
    usage,
    tabs: tabs.list(),
    active: tabs.active(),
    email: account.email(),
    teams,
    team,
    github,
    signingIn: account.waiting(),
    skipped: settings.get().skipped,
    recents: settings.get().recents.map(({ dir, at }) => ({ dir, at, name: basename(dir), framework: frameworkOf(dir), exists: existsSync(dir) })),
    home: homeRows({ recents: recentsWithRepo(), projects: accountProjects, now: Date.now() }),
    preferences: settings.get().preferences,
    update: updates.info(),
    node,
    project,
    invite: inviteWanted(settings.get(), account.email()),
    documents: app.getPath('documents'),
    fullScreen: fullScreen.on(),
    editor: editor.get(),
    agent: agentHere(),
    agents: agentChoices(),
    moreAgents: moreAgents()
  });

  const menuView = new WebContentsView({ webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true } });
  menuView.setBackgroundColor(TRANSPARENT);
  const accountMenu = menuLayer(
    { setBounds: (bounds) => menuView.setBounds(bounds), focus: () => menuView.webContents.focus() },
    { attach: () => window.contentView.addChildView(menuView), detach: () => window.contentView.removeChildView(menuView), attached: () => window.contentView.children.includes(menuView), size: () => window.getContentSize() },
    () => log('menu-layer-left', {})
  );
  const closeMenu = () => accountMenu.show(MenuState.Closed);
  window.on('resize', () => accountMenu.resize());
  window.on('focus', () => {
    accountMenu.check();
    refreshChats();
  });
  window.on('blur', closeMenu);
  menuView.webContents.on('unresponsive', closeMenu);
  setInterval(() => accountMenu.check(), LAYER_CHECK_MS).unref();
  menuView.webContents.on('render-process-gone', () => {
    closeMenu();
    menuView.webContents.reload();
  });
  window.webContents.on('render-process-gone', () => window.webContents.reload());

  const updateChats = (now: ReturnType<typeof state>): boolean => {
    const local = deskChats(now, summaries, account.userId(), summaries.get(tabs.homeId() ?? ''));
    const next = shared ? shared.chats(local) : local;
    const sig = JSON.stringify(next);
    if (sig === chatSig) {
      localChatRows = local;
      return false;
    }
    const wait = CHAT_PUSH_MS - (Date.now() - chatAt);
    if (wait > 0) {
      chatTimer ??= setTimeout(() => {
        chatTimer = undefined;
        refreshChats();
      }, wait);
      return false;
    }
    chatRows = next;
    localChatRows = local;
    chatSig = sig;
    chatAt = Date.now();
    return true;
  };

  function refreshChats(): void {
    if (updateChats(state())) {
      publish();
    }
  }

  const forgetChat = (project: string, chat: string) => {
    const next = chatRows.filter((row) => row.project !== project || row.chat !== chat);
    if (next.length === chatRows.length) {
      rail.forget([chat]);
      refreshChats();
      return;
    }
    chatRows = next;
    localChatRows = localChatRows.filter((row) => row.project !== project || row.chat !== chat);
    chatSig = JSON.stringify(next);
    chatAt = Date.now();
    rail.forget([chat]);
    publish();
  };

  const watcher = chatWatch(refreshChats);

  function watchOpen(): void {
    watcher.sync([...tabs.list().map((tab) => tab.dir).filter(Boolean), freeFolder(homedir())]);
  }

  const currentRail = () => {
    const synced = settings.get().syncedRail;
    if (synced) {
      return railOf(synced);
    }

    return settings.get().chatRail ?? emptyRail();
  };

  const pushDesk = (now: ReturnType<typeof state>) => {
    const chatRail = currentRail();
    tabs.sidebar(sidebarNews(localChatRows, chatRail, settings.get().syncedRail ?? undefined));
    tabs.inbox(inbox.rows());
    const desk = { ...deskState(now, summaries, process.platform, chatRows, settings.get().railOpen, settings.get().railWidth, currentFilter(), settings.get().projectSelections, chatRail), awayInbox: awayInbox() };
    const seen = { desk, seats: tabs.seats() };
    if (!stateChanged(lastDesk, seen)) {
      return;
    }
    lastDesk = stateText(seen);
    for (const tab of now.tabs) {
      const own = tab.id === now.active ? desk : deskState({ ...now, active: tab.id }, summaries, process.platform, chatRows, settings.get().railOpen, settings.get().railWidth, currentFilter(), settings.get().projectSelections, chatRail);
      tabs.send(tab.id, Channel.Desk, { ...own, awayInbox: desk.awayInbox, seat: tabs.seatOf(tab.id) });
    }
    tabs.sendHome(Channel.Desk, desk);
  };

  const publish = () => {
    const now = state();
    window.webContents.send(Channel.State, now);
    pushDesk(now);
    tabs.sendHome(Channel.HomeState, homeView(now, editors()));
    if (accountMenu.state() === MenuState.Open) {
      menuView.webContents.send(Channel.State, state());
    }
  };
  seedRail(settings, cliEnv(process.env, { editorPort: 0, cloud: false }, userData));
  const rail = railDesk(settings, (synced) => {
    shared?.sendRail(synced);
    publish();
  });
  shared = sharedSidebar({
    computers: async () => {
      if (!account.email()) {
        return [];
      }
      const found = await fetchComputers();
      if (!found) {
        return null;
      }

      return found.map(({ id, name, online }) => ({ id, name, online }));
    },
    open: (computer) => openComputerLine(computer, null, { base: CLOUD_BASE, token: account.token, name: hostname(), keys: join(feegaHome(), 'computer-links.json') }),
    rail: { synced: () => rail.synced(), merge: (incoming) => rail.merge(incoming) },
    account: { email: () => account.email(), follow: (listener) => account.follow(listener) },
    data: userData,
    inbox,
    changed: () => {
      refreshChats();
      publish();
    }
  });
  const updates = updateController({
    platform: process.platform,
    arch: process.arch,
    system: process.getSystemVersion(),
    version: app.getVersion(),
    userData,
    execPath: process.execPath,
    pid: process.pid,
    isPackaged: app.isPackaged,
    env: process.env,
    enabled: () => settings.get().preferences.automaticUpdates,
    changed: () => publish(),
    quit: () => app.quit()
  });
  const tabs = tabHost(window, publish, pids, {
    top: () => (chatNow() ? chatTop(process.platform, fullScreen.on()) : CHROME_HEIGHT),
    left: () => 0,
    options: () => ({ editorPort: settings.get().preferences.editorPort, cloud: settings.get().preferences.cloud }),
    opened: (dirs, active) => {
      settings.remember(dirs, active);
      watchOpen();
      refreshChats();
    },
    closed: (id) => {
      alerts.closed(id);
      dock.closed(id);
      askingTabs.delete(id);
      tabAsks.forget(id);
      chatTabs.delete(id);
      lastDesk = '';
      watchOpen();
      refreshChats();
      filterOn(currentFilter()) && queueMicrotask(() => ensureFilterFront());
    },
    leaving: (id) => leaveProjectFilter(id),
    shown: (id) => shownProject(id),
    pickNext: (ids) => pickNextProject(ids),
    reloaded: (id) => {
      chatTabs.delete(id);
      askingTabs.delete(id);
      tabAsks.park(id);
      const summary = summaries.get(id);
      if (summary?.inbox) {
        summaries.set(id, { ...summary, inbox: undefined });
        publish();
      }
    },
    evicted: (id) => {
      chatTabs.delete(id);
      askingTabs.delete(id);
      tabAsks.forget(id);
    },
    moved: (from, to) => {
      tabAsks.move(from, to);
      moveFilterKey(from, to);
    },
    saved: (dir, state) => settings.setTabs(dir, state),
    recents: () => settings.get().recents.map((recent) => recent.dir),
    busy: (id) => Boolean(summaries.get(id)?.working || summaries.get(id)?.waiting),
    log,
    home: {
      on: chatNow,
      arrival: async (dir, root) => {
        const lines = linesByDir.get(dir) ?? [];
        linesByDir.delete(dir);

        return arrivalOf({ dir, root, lines, agent: agentHere(), env: cliEnv(process.env, { editorPort: 0, cloud: false }, userData), now: Date.now(), stage: await stages.read(root) });
      },
      runtime: () => runtimeReady,
      settled: () => stages.settled()
    },
    reloadWanted: async (signal) => {
      const asked = await dialog.showMessageBox(window, { type: 'warning', message: 'The editor stopped answering', detail: 'Your saved edits are in your files. Reload the editor to go on, or wait for it.', buttons: ['Reload the editor', 'Wait'], defaultId: RELOAD_CHOICE, cancelId: WAIT_CHOICE, signal });

      return asked.response === RELOAD_CHOICE;
    },
    rail: (synced) => shared?.receive(synced),
    inboxAsk: inbox.take
  });
  function currentFilter(): ProjectFilterState {
    return settings.get().projectFilter;
  }
  function filterProjectsNow(): FilterProject[] {
    const open = tabs.list();
    const dirs = new Set(open.map((tab) => tab.dir));

    return [
      ...open.map((tab) => ({ key: tab.id, name: tab.name, folder: tab.dir, at: 0, kind: ProjectKind.Open })),
      ...settings.get().recents.filter((recent) => !dirs.has(recent.dir)).map((recent) => ({ key: recent.dir, name: basename(recent.dir), folder: recent.dir, at: recent.at, kind: ProjectKind.Recent }))
    ];
  }
  function saveFilter(next: ProjectFilterState): void {
    if (stateText(next) === stateText(settings.get().projectFilter)) {
      return;
    }
    settings.setProjectFilter(next);
  }
  function recoverFilter(): void {
    const filter = currentFilter();
    if (!filterOn(filter)) {
      return;
    }
    saveFilter(recoverProjectFilter(filter, filterProjectsNow(), existsSync, settings.get().projectSelections));
  }
  function shownProject(id: string | null): void {
    if (!id || restoring) {
      return;
    }
    const info = tabs.list().find((one) => one.id === id);
    const filter = currentFilter();
    if (!info || !filterOn(filter) || filter.keys.includes(id)) {
      return;
    }
    saveFilter(joinFilter(filter, { key: id, name: info.name, folder: info.dir, kind: ProjectKind.Open }, filterProjectsNow()));
  }
  function leaveProjectFilter(id: string): void {
    const filter = currentFilter();
    if (!filterOn(filter) || !filter.keys.includes(id)) {
      return;
    }
    saveFilter(leaveFilter(filter, id, filterProjectsNow()));
  }
  function moveFilterKey(from: string, to: string): void {
    const filter = currentFilter();
    if (!filterOn(filter) || !filter.keys.includes(from)) {
      return;
    }
    saveFilter(replaceKey(filter, from, to, filterProjectsNow()));
  }
  function pickNextProject(ids: string[]): FrontTarget | null {
    const filter = currentFilter();
    if (!filterOn(filter)) {
      return null;
    }

    return frontOf(filter, filterProjectsNow(), (key) => ids.includes(key), existsSync);
  }
  function ensureFilterFront(): void {
    const filter = currentFilter();
    if (!filterOn(filter)) {
      publish();
      return;
    }
    const active = tabs.active();
    if (active && filter.keys.includes(active)) {
      publish();
      return;
    }
    const projects = filterProjectsNow();
    const open = new Set(projects.filter((project) => project.kind === ProjectKind.Open).map((project) => project.key));
    const target = frontOf(filter, projects, (key) => open.has(key), existsSync);
    if (!target) {
      publish();
      return;
    }
    if (target.kind === 'activate') {
      tabs.activate(target.key);
      publish();
      return;
    }
    void openDir(target.folder).then(() => publish());
  }
  function changeFilter(act: DeskAct, key = '', chat = ''): void {
    const change = applyFilterAct({ filter: currentFilter(), selections: settings.get().projectSelections }, act, key, chat, filterProjectsNow(), existsSync);
    if (!change) {
      return;
    }
    if (change.selectionsChanged) {
      settings.setProjectSelections(change.selections);
    }
    if (change.filterChanged) {
      settings.setProjectFilter(change.filter);
    }
    ensureFilterFront();
  }
  const focusWindow = () => {
    if (window.isMinimized()) {
      window.restore();
    }
    window.show();
    window.focus();
  };
  const dock = dockBadge((count) => app.setBadgeCount(count));
  const alerts = desktopAlerts({
    focused: () => window.isFocused(),
    active: () => tabs.active(),
    reveal: (tab) => (focusWindow(), tabs.activate(tab, Front.Talk)),
    openChat: (tab, chat) => tabs.send(tab, Channel.OpenChat, chat),
    notify: ({ title, text, face }, click) => {
      const note = new Notification({ title: title || APP_NAME, body: text, ...(face && { icon: nativeImage.createFromDataURL(face) }) });
      note.on('click', click);
      note.show();
      return note;
    },
    badge: dock.permissions
  });
  const reports = desktopReport({
    records: fileNudgeRecords(join(userData, 'report-nudge.json')),
    enabled: () => editor.get()[SettingKey.Notifications] === true && editor.get()[SettingKey.NotifyReport] === true,
    now: () => new Date(),
    rootOf: (tab) => tabs.list().find((info) => info.id === tab)?.dir ?? null,
    badge: dock.report,
    notify: (text, tab) => {
      const note = new Notification({ title: APP_NAME, body: text });
      note.on('click', () => (focusWindow(), tabs.activate(tab, Front.Talk)));
      note.show();
    }
  });
  ipcMain.handle(Channel.CapturePage, (_event, raw: unknown) => {
    const ask = pageShotAskOf(raw);

    return ask ? pageShot(ask) : null;
  });
  const saved = new Set<string>();
  ipcMain.handle(Channel.SavePng, async (event, raw: unknown) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const file = await savePng(raw, {
      downloads: () => app.getPath('downloads'),
      choose: async (suggested) => {
        const options = { defaultPath: suggested, filters: [{ name: 'PNG', extensions: ['png'] }] };
        const picked = await (parent ? dialog.showSaveDialog(parent, options) : dialog.showSaveDialog(options));

        return picked.canceled ? null : (picked.filePath ?? null);
      },
      write: (path, bytes) => writeFile(path, bytes)
    }).catch(() => null);
    file && saved.add(file);

    return file;
  });
  ipcMain.handle(Channel.SaveFile, async (event, raw: unknown) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const result = await saveFile(raw, {
      downloads: () => app.getPath('downloads'),
      choose: async (suggested) => {
        const picked = await (parent ? dialog.showSaveDialog(parent, { defaultPath: suggested }) : dialog.showSaveDialog({ defaultPath: suggested }));

        return picked.canceled ? null : (picked.filePath ?? null);
      },
      write: (path, bytes) => writeFile(path, bytes)
    });
    result.ok && saved.add(result.file);

    return result;
  });
  ipcMain.handle(Channel.RevealFile, (_event, file: unknown) => typeof file === 'string' && saved.has(file) && shell.showItemInFolder(file));
  ipcMain.handle(Channel.CapturePageSnap, (_event, raw: unknown) => {
    const ask = pageSnapAskOf(raw);

    return ask ? pageSnap(ask) : null;
  });
  ipcMain.handle(Channel.Report, (event, summary: ReportSummary) => {
    const tab = tabs.tabOf(event.sender);
    if (tab) {
      reports(tab, summary);
    }
  });
  ipcMain.handle(Channel.Alert, (event, alert: Alert) => {
    const tab = tabs.tabOf(event.sender);
    if (tab) {
      alerts.show(tab, alert);
    }
  });
  ipcMain.handle(Channel.AlertClear, (event, chat: string) => {
    const tab = tabs.tabOf(event.sender);
    if (tab) {
      alerts.clear(tab, chat);
    }
  });

  const openDir = async (dir: string): Promise<OpenAnswer> => {
    const answer = await tabs.open(dir);
    answer.ok && settings.visit(dir);

    return answer;
  };

  const openDropped = async (paths: string[]) => {
    for (const dir of paths.filter((path) => statSync(path, { throwIfNoEntry: false })?.isDirectory())) {
      const answer = await openDir(dir);
      if (!answer.ok && !tabs.idOf(dir)) {
        dialog.showErrorBox(basename(dir), answer.reason);
      }
    }
  };
  ipcMain.on(Channel.FoldersDropped, (_event, paths: string[]) => void openDropped(paths));

  const wakeDirs = () => tabs.list().map((info) => info.dir);
  const showWakeSettings = wakeSettingsWindow(Date.now);
  const pauseAll = (pause: 'resume' | '1h' | 'tomorrow') => Promise.all(wakeDirs().map((dir) => changeSettings(dir, { pause }, Date.now())));
  const openProposal = (dir: string) => (focusWindow(), openDir(dir));
  const openLinked = (target: ProposalTarget) => {
    const dir = knownProposal(target, [...wakeDirs(), ...settings.get().recents.map((one) => one.dir)]);
    if (dir) {
      openProposal(dir);
      return;
    }
    focusWindow();
    void dialog.showMessageBox(window, { type: 'info', message: 'Feega did not open this folder', detail: `${target.dir}\n\n${NOT_OPENED_HERE}` });
  };
  const announced = proposalAlerts({
    enabled: () => editor.get()[SettingKey.Notifications] === true,
    notify: (text, click) => {
      const note = new Notification({ title: APP_NAME, body: text });
      note.on('click', click);
      note.show();
    },
    open: openProposal
  });
  const announceTimer = setInterval(() => void announced(wakeDirs()).catch(() => undefined), PROPOSAL_POLL_MS);
  announceTimer.unref();
  const TRAY_ACTS: Record<Act, (item: Item) => Promise<unknown> | void> = {
    [Act.Open]: (item) => openProposal(item.dir!),
    [Act.Discard]: (item) => discardProposal(item.dir!, item.id!),
    [Act.Pause]: () => pauseAll('1h'),
    [Act.PauseDay]: () => pauseAll('tomorrow'),
    [Act.Resume]: () => pauseAll('resume'),
    [Act.Settings]: () => {
      const dir = tabs.list().find((info) => info.id === tabs.active())?.dir ?? wakeDirs()[0];
      if (dir) {
        showWakeSettings(dir);
      }
    },
    [Act.Quit]: () => app.quit()
  };
  const wake = wakeTray({
    icon: nativeImage.createFromPath(ICON_PATH).resize({ width: TRAY_ICON_SIZE, height: TRAY_ICON_SIZE }),
    view: () => wakeView(wakeDirs(), Date.now()),
    act: (item) => void Promise.resolve(TRAY_ACTS[item.act!](item)).then(() => wake.refresh())
  });
  window.on('close', (event) => {
    if (!closing) {
      event.preventDefault();
      window.hide();
    }
  });
  app.on('activate', focusWindow);

  const refreshProjects = async () => {
    accountProjects = account.email() ? await fetchProjects() : null;
    publish();
  };
  const teamsApi = cloudApi({ base: CLOUD_BASE, token: account.token });
  const teamList = teamsHost({
    api: teamsApi,
    signedIn: async () => account.email() !== null,
    shown: (list) => {
      teams = list;
      publish();
    },
    openExternal: (url) => void shell.openExternal(url),
    reseen: () => void refreshProjects()
  });
  const teamCalls = teamApi({ base: CLOUD_BASE, token: account.token });
  const loadTeam = async () => {
    const current = teams.find((one) => one.active) ?? teams[0];
    team = current && account.email() ? await teamCalls.detail(current.id) : null;
    publish();
  };
  const showTeams = async () => {
    await teamList.show();
    await loadTeam();
  };
  const afterTeamChange = async (outcome: { message: string; orgId: string | null }) => {
    if (outcome.orgId) {
      await teamsApi.chooseTeam(outcome.orgId).catch(() => undefined);
    }
    await showTeams();
    return outcome.message;
  };
  const githubLine = githubHost({
    api: teamsApi,
    signedIn: async () => account.email() !== null,
    shown: (menu) => {
      github = menu;
      publish();
    },
    openExternal: (url) => void shell.openExternal(url)
  });
  let signedInAs = account.email();
  account.follow(() => {
    const email = account.email();
    if (email === signedInAs) {
      return;
    }
    signedInAs = email;
    publish();
    void refreshProjects();
    void showTeams();
    void githubLine.show();
  });
  const projectById = (id: string) => accountProjects?.find((candidate) => candidate.id === id);

  ipcMain.handle(Channel.GetState, state);
  ipcMain.handle(Channel.RefreshProjects, refreshProjects);
  ipcMain.handle(Channel.ChooseTeam, async (_event, id: string) => {
    await teamList.choose(id);
    await loadTeam();
  });
  ipcMain.handle(Channel.TeamOp, async (_event, request: TeamRequest) => {
    const current = teams.find((one) => one.active) ?? teams[0];
    return current ? afterTeamChange(await teamCalls.run(current.id, request)) : '';
  });
  ipcMain.handle(Channel.CreateTeam, async (_event, name: string) => afterTeamChange(await teamCalls.create(name)));
  ipcMain.handle(Channel.AcceptInvite, async (_event, token: string) => afterTeamChange(await teamCalls.accept(token)));
  ipcMain.handle(Channel.ManageTeam, () => teamList.manage());
  ipcMain.handle(Channel.OpenInBrowser, (_event, id: string) => {
    const found = projectById(id);
    return found?.repo ? shell.openExternal(`${CLOUD_BASE}/app/p/${found.repo.replace('/', '--')}`) : undefined;
  });
  const cloneRepo = async (repo: string) => {
    const picked = await dialog.showOpenDialog(window, { properties: ['openDirectory', 'createDirectory'], defaultPath: app.getPath('documents') });
    if (picked.canceled || !picked.filePaths[0]) {
      return;
    }
    const target = join(picked.filePaths[0], basename(repo));
    execFile('git', ['clone', `https://github.com/${repo}.git`, target], (failure, _out, errors) => {
      if (failure) {
        dialog.showErrorBox('Clone failed', errors || failure.message);
        return;
      }
      openDir(target);
    });
  };
  ipcMain.handle(Channel.CloneProject, (_event, id: string) => {
    const found = projectById(id);
    return found?.repo ? cloneRepo(found.repo) : undefined;
  });
  const openRequested = async ({ repo }: OpenRequest) => {
    focusWindow();
    const plan = requestStep(recentsWithRepo(), repo);
    if (plan.step === OpenStep.OpenDir) {
      openDir(plan.dir);
      return;
    }
    const asked = await dialog.showMessageBox(window, { type: 'question', message: `${repo} is not on this computer`, detail: CLONE_RUNS_CODE, buttons: ['Clone', 'Cancel'], defaultId: 0, cancelId: 1 });
    if (asked.response === 0) {
      await cloneRepo(repo);
    }
  };
  ipcMain.handle(Channel.SignIn, async (_event, provider?: SignInProvider) => {
    await account.start(publish, provider);
    publish();
    void refreshProjects();
    void showTeams();
    void githubLine.show();
  });
  ipcMain.handle(Channel.CancelSignIn, () => account.cancel());
  const signOut = () => {
    account.clear();
    shared?.signOut();
    settings.unskip();
    void refreshProjects();
    void showTeams();
    void githubLine.show();
  };
  ipcMain.handle(Channel.SignOut, signOut);
  ipcMain.handle(Channel.Skip, () => {
    settings.skip();
    publish();
  });
  const pickFolder = async (lines: Line[] = []): Promise<OpenAnswer | null> => {
    const picked = await dialog.showOpenDialog(window, { properties: ['openDirectory'] });

    return picked.canceled || !picked.filePaths[0] ? null : openWithThread(picked.filePaths[0], lines);
  };
  ipcMain.handle(Channel.PickFolder, (_event, lines: Line[] = []) => pickFolder(lines));
  ipcMain.handle(Channel.HomeState, () => homeView(state(), editors()));
  ipcMain.on(Channel.Landing, (event) => (event.returnValue = tabs.landed(event.sender)));
  ipcMain.on(Channel.KeepStage, (event, key: unknown, spots: unknown) => {
    const root = tabs.shownRoot(event.sender);
    root && stages.keep(root, event.sender, key, spots);
  });
  ipcMain.on(Channel.Arrived, (event) => tabs.arrived(event.sender));
  ipcMain.on(Channel.FlushWork, (event) => tabs.flushed(event.sender));
  ipcMain.on(Channel.HomeRoute, (_event, on: boolean) => tabs.homeRoute(on));
  ipcMain.handle(Channel.Desk, (event) => {
    const now = state();
    updateChats(now);
    watchOpen();
    const id = tabs.tabOf(event.sender);

    return { ...deskState(id ? { ...now, active: id } : now, summaries, process.platform, chatRows, settings.get().railOpen, settings.get().railWidth, currentFilter(), settings.get().projectSelections, currentRail()), awayInbox: awayInbox(), seat: id ? tabs.seatOf(id) : undefined };
  });
  ipcMain.handle(Channel.TakeTab, (event) => {
    const id = tabs.tabOf(event.sender);

    return id ? tabAsks.take(id) : [];
  });
  ipcMain.on(Channel.DeskSummary, (event, summary: DeskSummary) => {
    const id = tabs.tabOf(event.sender);
    if (!id) {
      return;
    }
    summaries.set(id, summary);
    updateChats(state());
    publish();
  });
  const takePending = (id: string | null): string | null => {
    if (!id) {
      return null;
    }
    const dir = tabs.list().find((info) => info.id === id)?.dir ?? '';
    const key = dirKey(dir);
    const chat = key ? (pendingChats.get(key) ?? null) : null;
    if (!key || !chat) {
      return null;
    }
    pendingChats.delete(key);

    return chatExists(dir, chat, account.userId()) ? chat : null;
  };
  ipcMain.handle(Channel.TakeAsks, (event) => {
    const id = tabs.tabOf(event.sender);
    const dir = tabs.list().find((info) => info.id === id)?.dir ?? '';
    id && askingTabs.add(id);
    const asks = [...((id && queuedAsks.get(id)) || []), ...(followsByDir.get(dir) ?? [])];
    id && queuedAsks.delete(id);
    followsByDir.delete(dir);

    return asks;
  });
  ipcMain.handle(Channel.TakeChat, (event) => {
    const id = tabs.tabOf(event.sender);
    const tab = tabs.list().find((one) => one.id === id);
    if (!id || !tab?.dir) {
      return null;
    }
    chatTabs.add(id);

    return takePending(id);
  });
  ipcMain.handle(Channel.HoldNewAsk, (_event, text: string) => void heldForNew.push(text));
  ipcMain.handle(Channel.ChooseAgent, (_event, id: string) => {
    settings.chooseAgent(id);
    publish();
  });
  ipcMain.handle(Channel.ForgetRecent, (_event, dir: string) => {
    settings.forget(dir);
    tabs.forget(dir);
    leaveProjectFilter(dir);
    publish();
  });
  ipcMain.handle(Channel.QueueAsk, (_event, id: string, text: string) => {
    if (!text) {
      return;
    }
    if (askingTabs.has(id)) {
      tabs.send(id, Channel.PushAsk, text);
      return;
    }
    queuedAsks.set(id, [...(queuedAsks.get(id) ?? []), text]);
  });
  const TAB_CHANNEL: Record<DeskAct.ProjectMenu | DeskTabAsk['act'], Channel> = {
    [DeskAct.ShowTab]: Channel.DeskShowTab,
    [DeskAct.AddChat]: Channel.DeskAddChat,
    [DeskAct.CloseTab]: Channel.DeskCloseTab,
    [DeskAct.ProjectMenu]: Channel.DeskProjectMenu
  };
  const sendTabAsk = (key: string, ask: DeskTabAsk) => tabs.send(key, TAB_CHANNEL[ask.act], ask.tab);
  const routeTab = (act: DeskAct.ShowTab | DeskAct.CloseTab, key: string, tab?: string) => {
    if (!tab || !tabs.list().some((one) => one.id === key)) {
      return;
    }
    if (act === DeskAct.ShowTab) {
      tabs.activate(key);
    }
    const ask = tabAsks.ask(key, act, tab);
    if (ask) {
      sendTabAsk(key, ask);
      return;
    }
    if (act === DeskAct.CloseTab) {
      tabs.removeView(key, tab);
    }
  };
  const routeMenu = (key: string, part?: string) => {
    if (!tabs.list().some((one) => one.id === key)) {
      return;
    }
    tabs.activate(key, part === MenuPart.Chat ? Front.Talk : Front.Page);
    const ask = tabAsks.ask(key, DeskAct.ProjectMenu, part ?? '');
    if (ask) {
      sendTabAsk(key, ask);
    }
  };
  const openTalking = async (dir: string) => {
    const opened = tabs.idOf(dir) ? null : await openDir(dir);
    const id = tabs.idOf(dir);
    id && tabs.activate(id, Front.Talk);

    return opened;
  };
  const routeAddChat = async (key: string, chat?: string) => {
    const dir = tabs.list().find((one) => one.id === key)?.dir ?? key;
    if (!chat) {
      return;
    }
    if (!chatExists(dir, chat, account.userId())) {
      forgetChat(key, chat);
      return;
    }
    await openTalking(dir);
    const id = tabs.idOf(dir);
    const ask = id ? tabAsks.ask(id, DeskAct.AddChat, chat) : null;
    if (id && ask) {
      sendTabAsk(id, ask);
    }
  };
  const DESK_ACTS: Record<Exclude<DeskAct, DeskAct.SetRoom | DeskAct.TakeShell | DeskAct.ReachChat>, (key: string, chat?: string, tab?: string) => unknown> = {
    [DeskAct.ShowTab]: (key, _chat, tab) => routeTab(DeskAct.ShowTab, key, tab),
    [DeskAct.CloseTab]: (key, _chat, tab) => routeTab(DeskAct.CloseTab, key, tab),
    [DeskAct.ProjectMenu]: (key, _chat, part) => routeMenu(key, part),
    [DeskAct.AddChat]: (key, chat) => routeAddChat(key, chat),
    [DeskAct.Inbox]: (key, ask) => tabs.list().some((one) => one.id === key) && tabs.send(key, Channel.DeskInbox, ask),
    [DeskAct.AwayInbox]: inbox.ask,
    [DeskAct.Switch]: (key, chat) => {
      const tab = tabs.list().find((one) => one.id === key);
      if (tab) {
        if (chat && !chatExists(tab.dir, chat, account.userId())) {
          forgetChat(tab.id, chat);
          return undefined;
        }
        tabs.activate(key, chat ? Front.Talk : Front.Page);
        if (!chat) {
          return undefined;
        }
        if (chatTabs.has(key)) {
          tabs.send(key, Channel.OpenChat, chat);
          return undefined;
        }
        const normalized = dirKey(tab.dir);
        normalized && pendingChats.set(normalized, chat);
        return undefined;
      }
      if (chat && !chatExists(key, chat, account.userId())) {
        forgetChat(key, chat);
        return undefined;
      }
      if (chat) {
        const normalized = dirKey(key);
        normalized && pendingChats.set(normalized, chat);
      }
      return chat ? openTalking(key) : openDir(key);
    },
    [DeskAct.ToggleRail]: () => {
      const open = !settings.get().railOpen;
      settings.setRailOpen(open);
      if (open) {
        updateChats(state());
      }
      publish();
      return undefined;
    },
    [DeskAct.SetRailWidth]: (key) => {
      const width = Number(key);
      if (width === settings.get().railWidth) {
        return undefined;
      }
      settings.setRailWidth(width);
      publish();
      return undefined;
    },
    [DeskAct.PickFolder]: () => pickFolder(),
    [DeskAct.OpenCloud]: (key) => {
      const found = projectById(key);
      return found?.repo ? shell.openExternal(`${CLOUD_BASE}/app/p/${found.repo.replace('/', '--')}`) : shell.openExternal(`${CLOUD_BASE}/app`);
    },
    [DeskAct.InstallUpdate]: () => updates.install(),
    [DeskAct.CheckUpdates]: () => updates.check(CheckMode.Manual),
    [DeskAct.CloseProject]: (key) => tabs.close(key),
    [DeskAct.OpenBrowser]: (key) => {
      const url = tabs.list().find((tab) => tab.id === key)?.url;
      return url ? shell.openExternal(url) : undefined;
    },
    [DeskAct.ShowFolder]: (key) => {
      const dir = tabs.list().find((tab) => tab.id === key)?.dir;
      return dir ? shell.showItemInFolder(dir) : undefined;
    },
    [DeskAct.CloudHome]: () => shell.openExternal(`${CLOUD_BASE}/app`),
    [DeskAct.Store]: () => (tabs.activate(null), window.webContents.send(Channel.ShowRoute, 'marketplace')),
    [DeskAct.CancelSignIn]: () => account.cancel(),
    [DeskAct.SignOut]: () => signOut(),
    [DeskAct.NewProduct]: () => {
      tabs.activate(null);
      chatNow() ? tabs.sendHome(Channel.HomeProduct) : window.webContents.send(Channel.ShowRoute, 'new-project');
    },
    [DeskAct.FilterAll]: () => changeFilter(DeskAct.FilterAll),
    [DeskAct.FilterOnly]: (key) => changeFilter(DeskAct.FilterOnly, key),
    [DeskAct.FilterToggle]: (key) => changeFilter(DeskAct.FilterToggle, key),
    [DeskAct.FilterNamed]: (key) => changeFilter(DeskAct.FilterNamed, key),
    [DeskAct.FilterSave]: (key) => changeFilter(DeskAct.FilterSave, key),
    [DeskAct.FilterRename]: (key, chat) => changeFilter(DeskAct.FilterRename, key, chat),
    [DeskAct.FilterDelete]: (key) => changeFilter(DeskAct.FilterDelete, key),
    [DeskAct.FilterRestore]: (key, chat) => changeFilter(DeskAct.FilterRestore, key, chat),
    [DeskAct.ChatRail]: (key) => void rail.act(key)
  };
  ipcMain.handle(Channel.DeskAct, (event, act: DeskAct, key: string, chat?: string, tab?: string) => {
    if (act === DeskAct.SetRoom) {
      const room = roomFrom(key);
      room && tabs.room(event.sender, room);
      return undefined;
    }
    if (act === DeskAct.ReachChat) {
      tabs.reachChat(event.sender);
      return undefined;
    }
    if (act === DeskAct.TakeShell) {
      const id = tabs.tabOf(event.sender);
      id && id === tabs.active() && tabs.activate(id, Front.Talk);
      return undefined;
    }

    return DESK_ACTS[act]?.(key, chat, tab);
  });
  const place = placeService({
    windows: () => tabs.windows(),
    send: (key, draft) => tabs.send(key, Channel.PlaceCarry, draft),
    show: (key) => tabs.activate(key !== null && tabs.list().some((tab) => tab.id === key) ? key : null, Front.Talk),
    open: async (dir) => (await openDir(dir)).ok,
    pick: async () => {
      const picked = await dialog.showOpenDialog(window, { properties: ['openDirectory'] });

      return picked.canceled || !picked.filePaths[0] ? null : picked.filePaths[0];
    }
  });
  ipcMain.handle(Channel.PlaceHome, (_event, draft: CarriedDraft) => place.home(draft));
  ipcMain.handle(Channel.PlaceProject, (_event, key: string, draft: CarriedDraft) => place.project(key, draft));
  ipcMain.handle(Channel.PlaceFolder, (_event, draft: CarriedDraft) => place.folder(draft));
  ipcMain.handle(Channel.PlaceTake, (event) => {
    const id = tabs.tabOf(event.sender);

    if (!id) {
      return null;
    }

    const tab = tabs.list().find((one) => one.id === id);

    return place.take(tab?.dir ?? '');
  });
  const openWithThread = (dir: string, lines: Line[]): Promise<OpenAnswer> => {
    lines.length > 0 && linesByDir.set(dir, lines);

    return openDir(dir);
  };
  ipcMain.handle(Channel.OpenDir, (_event, dir: string, follow = '', lines: Line[] = []) => {
    follow && followsByDir.set(dir, [...(followsByDir.get(dir) ?? []), follow]);

    return openWithThread(dir, lines);
  });
  ipcMain.handle(Channel.ThreadNow, (_event, lines: Line[]) => void (threadOfNew = lines));
  ipcMain.handle(Channel.CloseTab, (_event, id: string) => tabs.close(id));
  ipcMain.handle(Channel.RetryTab, (_event, id: string) => void tabs.retry(id));
  ipcMain.on(Channel.Immersive, (_event, on: boolean) => tabs.immersive(on));
  ipcMain.on(Channel.HomeFills, (_event, on: boolean) => tabs.fills(on));
  ipcMain.on(Channel.Playing, (event, on: boolean) => {
    const id = tabs.tabOf(event.sender);
    id && tabs.play(id, on);
  });
  ipcMain.on(Channel.Views, (event, state: DeskTabs) => {
    tabs.views(event.sender, state);
  });
  ipcMain.handle(Channel.PickView, (_event, id: string, view: string) => tabs.pickView(id, view));
  ipcMain.handle(Channel.DropView, (_event, id: string, view: string) => tabs.dropView(id, view));
  ipcMain.handle(Channel.Activate, (_event, id: string | null) => tabs.activate(id));
  const menu = () => installMenu({ showSettings: () => (tabs.active() === null ? tabs.sendHome(Channel.ShowSettings) : tabs.sendActive(Channel.ShowSettings)), showWake: () => void TRAY_ACTS[Act.Settings]({}), checkUpdates: () => void updates.check(CheckMode.Manual), toggleTrace: () => void toggleTrace(), cloud: settings.get().preferences.cloud, setCloud });
  const setCloud = (on: boolean) => {
    settings.prefer({ cloud: on });
    menu();
    publish();
  };
  ipcMain.on(Channel.OpenSettings, (event) => event.sender.send(Channel.ShowSettings));
  const applyFrame = () => {
    const chat = chatNow();
    if (process.platform === 'darwin') {
      window.setWindowButtonPosition(chat ? CHAT_LIGHTS : { x: 12, y: 11 });
    } else {
      window.setTitleBarOverlay({ height: chat ? CHAT_ROW_HEIGHT : CHROME_HEIGHT });
    }
    tabs.relayout();
  };
  ipcMain.handle(Channel.SetEditorSetting, (_event, key: SettingKey, value: SettingValue) => {
    editor.set(key, value);
    applyFrame();
    key === SettingKey.Layout && tabs.reloadAll();
    publish();
  });
  ipcMain.handle(Channel.Preferences, () => settings.get().preferences);
  ipcMain.handle(Channel.SetPreferences, (_event, change: Partial<Preferences>) => {
    settings.prefer(change);
    menu();
    publish();
  });
  const create = projectCreator(() => catalogAt(bundledDir()), nodePorts(), (progress) => {
    project = progress ? { name: progress.name, step: progress.step, line: progress.line, error: '' } : null;
    publish();
  });
  ipcMain.handle(Channel.PickParent, async () => {
    const picked = await dialog.showOpenDialog(window, { properties: ['openDirectory', 'createDirectory'], defaultPath: app.getPath('documents') });
    return picked.canceled ? null : (picked.filePaths[0] ?? null);
  });
  ipcMain.handle(Channel.CreateProject, async (_event, ask: NewProjectAsk) => {
    const out = await create(ask);
    if (!out.ok) {
      project = { name: ask.name, step: 'failed', line: '', error: out.reason };
      publish();
      return;
    }
    project = null;
    settings.created();
    openDir(out.dir);
  });
  newProjectHost({
    preferred: agentHere,
    dictationApp: shippedDictation(),
    sayVoice: (message, from) => {
      const { sender } = from as IpcMainInvokeEvent;
      !sender.isDestroyed() && sender.send(Channel.HomeVoice, message);
    },
    env: cliEnv(process.env, { editorPort: settings.get().preferences.editorPort, cloud: settings.get().preferences.cloud }, userData),
    catalog: () => catalogAt(bundledDir()),
    open: (dir) => {
      heldForNew.length > 0 && followsByDir.set(dir, heldForNew.splice(0));
      const lines = threadOfNew;
      threadOfNew = [];
      void openWithThread(dir, lines);
    },
    documents: app.getPath('documents'),
    reveal: openDir,
    isOpen: (dir) => tabs.idOf(dir) !== null,
    handle: (channel, handler) => ipcMain.handle(channel, handler as Parameters<typeof ipcMain.handle>[1]),
    push: (message, from) => {
      const { sender } = from as IpcMainInvokeEvent;
      !sender.isDestroyed() && sender.send(Channel.NewProjectEvent, message);
    }
  });
  registerDesignRead(ipcMain.handle.bind(ipcMain) as Parameters<typeof registerDesignRead>[0], { api: teamsApi.figma, openExternal: (url) => void (shellUrlAllowed(url) && shell.openExternal(url)) });
  ipcMain.handle(Channel.ClearProject, () => {
    project = null;
    publish();
  });
  ipcMain.handle(Channel.Copy, (_event, text: string) => clipboard.writeText(text));
  ipcMain.handle(Channel.OpenUrl, (_event, url: string) => (shellUrlAllowed(url) ? shell.openExternal(url) : undefined));
  ipcMain.handle(Channel.DismissInvite, () => {
    settings.dismissInvite();
    publish();
  });
  const checkRuntime = async () => {
    node = { status: NodeStatus.Checking, message: '' };
    publish();
    await readLoginPath({ platform: process.platform, env: process.env, run: runShell });
    runtimeFound();
    const found = await checkNode(runTool);
    node = found.ok ? { status: NodeStatus.Ready, message: found.node } : { status: NodeStatus.Problem, message: found.message };
    publish();
    return found.ok;
  };
  ipcMain.handle(Channel.CheckNode, checkRuntime);
  ipcMain.handle(Channel.OpenLink, (_event, link: Link) => shell.openExternal(LINKS[link]));
  ipcMain.handle(Channel.Overlay, (_event, open: boolean) => tabs.overlay(open));
  ipcMain.handle(Channel.Menu, (_event, next: MenuState) => {
    accountMenu.show(next);
    publish();
  });
  ipcMain.on(Channel.Usage, (_event, percent: number | null) => {
    usage = percent;
    publish();
  });
  ipcMain.handle(Channel.LogoMenu, () => tabs.sendActive(Channel.LogoMenu));
  ipcMain.handle(Channel.PhoneMenu, () => (tabs.active() === null ? tabs.sendHome(Channel.PhoneMenu) : tabs.sendActive(Channel.PhoneMenu)));
  ipcMain.handle(Channel.CheckUpdates, () => updates.check(CheckMode.Manual));
  ipcMain.handle(Channel.InstallUpdate, () => updates.install());
  ipcMain.handle(Channel.Quit, () => app.quit());

  menu();
  updates.start();

  const reopenLast = () => {
    const wanted = settings.get().preferences.reopenOnLaunch && (chatNow() || account.email() !== null || settings.get().skipped);
    if (!wanted) {
      return 0;
    }

    const plan = reopenPlan(settings.get(), existsSync);
    if (chatNow()) {
      restoring = true;
      plan.dirs.forEach((dir) => tabs.doze(dir, settings.get().projectTabs[dir] ?? null));
      restoring = false;
      recoverFilter();
      if (filterOn(currentFilter())) {
        ensureFilterFront();
      } else {
        tabs.activate(plan.active && tabs.idOf(plan.active));
      }

      return plan.dirs.length;
    }
    restoring = true;
    for (const dir of plan.dirs) {
      void tabs.open(dir);
    }
    restoring = false;
    filterOn(currentFilter()) || tabs.activate(plan.active && tabs.idOf(plan.active));
    recoverFilter();
    if (filterOn(currentFilter())) {
      ensureFilterFront();
    }

    return plan.dirs.length;
  };

  void shared?.refresh();
  tabs.ready();
  watchOpen();
  const reopenedEarly = chatNow() ? reopenLast() : null;
  void window.loadFile(join(__dirname, 'renderer', 'index.html'));
  void menuView.webContents.loadFile(join(__dirname, 'renderer', 'index.html'), { hash: MENU_HASH });

  deliverLink = (url) => {
    const proposal = proposalTargetOf(url);
    if (proposal) {
      openLinked(proposal);
      return;
    }
    const open = openRequestOf(url);
    if (open) {
      void openRequested(open);
      return;
    }
    if (acceptDeepLink(url)) {
      focusWindow();
    }
  };
  const launchLink = linkOfArgv(process.argv);
  for (const url of [...queuedLinks.splice(0), ...(launchLink ? [launchLink] : [])]) {
    deliverLink(url);
  }

  const openFirstProject = async (reopened: number) => {
    const wanted = firstLaunchWanted({ seen: await fileOnboardingStore().read(), reopened });
    if (!wanted) {
      return;
    }

    const candidates = launchCandidates({ argv: process.argv, cwd: process.cwd(), packaged: app.isPackaged });
    const plan = await launchPlan(candidates, process.cwd(), [parse(process.cwd()).root, homedir()], diskTree);
    if (plan.step === Launch.Project) {
      openDir(plan.dir);
    }
  };
  window.webContents.once('did-finish-load', () => {
    void refreshProjects();
    void showTeams();
    void githubLine.show();
    void checkRuntime()
      .then((ready) => (ready ? openFirstProject(reopenedEarly ?? reopenLast()) : undefined));
  });

  let closing = false;
  app.on('before-quit', (event) => {
    if (closing) {
      return;
    }
    event.preventDefault();
    closing = true;
    void tabs
      .closeAll()
      .then(() => updates.applyOnQuit())
      .finally(() => app.exit(0));
  });
});

app.on('window-all-closed', () => app.quit());
