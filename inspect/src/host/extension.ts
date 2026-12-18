import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, relative } from 'node:path';
import * as vscode from 'vscode';
import { Problem, type EditAsk } from '../messages';
import { urlOf } from './attach-url';
import { chosenApp } from './app-root';
import { diskTree } from './disk-tree';
import { NO_APP_MESSAGE } from './first-run';
import { Command, HOME_VIEW } from './commands';
import { HOME_STYLES } from './home/home-html';
import { homeLanding, type EditResult } from './home/landing';
import { homePanelHtml, homeRequests, type PanelRequest } from './home/panel';
import { desktopSettingsPath } from './home/recents';
import { homeRowSource } from './home/rows-source';
import { nodeScanFs } from './home/scan';
import { SCAN } from './home/scan-table';
import { catalogAt, nodePorts } from '../../../cli/lib/scaffold/node-ports';
import { scaffoldProject } from '../../../cli/lib/scaffold/scaffold';
import { devReload } from './dev-reload';
import { panelHtml } from './panel-html';
import { routeOfFile } from './page-route';
import { keptServers } from './kept-servers';
import { killOrphans } from './orphans';
import type { Running } from './dev-server';
import { appOf, inspectSession, type Session } from './session';
import { defaultBrowser } from './chrome-session/default-browser';
import { keychainPassword } from './chrome-session/keychain';
import { readSignIn } from './chrome-session/read';
import { EDITOR_OAUTH_PATH, editorOauthLink, setOauthCookies, setOauthReady } from './oauth-return';
import { signInFromUri } from './sign-in';
import { DEV_PLUGINS_SETTING, approveInModal, beforeProvider, vsCodePlatform, type VsCodeHost } from './vscode-platform';
import { accountToken } from './account';
import { cloudApi } from './cloud-api';
import { editorServer } from './editor-server';
import type { Platform } from './platform';
import { RELAY_URL } from './share/share-host';
import { cloudShare } from './share/share-port-factory';
import { policyOf } from './share/p2p/candidates';
import { loadRuntime } from './share/p2p/datachannel-runtime';
import { withRemoteEditor } from './share/remote-editor';
import { httpFetcher } from '@feega/plugin-store/fetcher';
import { installPlugin } from '@feega/plugin-store/install';
import { pluginsRoot } from '@feega/plugin-store/registry';
import { questionOf } from '@feega/plugin-store/review';
import { sourceOf } from '@feega/plugin-store/source';
import { IMPORT_URL_HINT, importUrlOf } from '../../../cli/lib/figma-sites/import-url';
import { Verdict } from '../../../cli/lib/figma-sites/report';
import { homeMigration, runImport } from '../../../cli/lib/figma-sites/run-import';
import { importFromFigmaSites, verdictMessage, type ImportUi } from './figma-sites-import';

const VIEW_TYPE = 'feegaInspect.panel';
const TITLE = 'Feega';
const SECTION = 'feegaInspect';
const SIGN_IN_PATH = '/signin';

type Open = { panel: vscode.WebviewPanel; session: Session };

let opened: Open | null = null;
let host: VsCodeHost | null = null;
const befores = new Map<string, string>();
const kept = keptServers<Running>();

const mediaOf = (context: vscode.ExtensionContext) => vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview');

function render(panel: vscode.WebviewPanel, context: vscode.ExtensionContext) {
  const stamp = Date.now();
  const asset = (name: string) => `${panel.webview.asWebviewUri(vscode.Uri.joinPath(mediaOf(context), name))}?v=${stamp}`;
  panel.webview.html = panelHtml({ script: asset('panel.js'), style: asset('panel.css'), cspSource: panel.webview.cspSource, nonce: randomBytes(16).toString('base64') });
}

function panelOf(context: vscode.ExtensionContext): vscode.WebviewPanel {
  const panel = vscode.window.createWebviewPanel(VIEW_TYPE, TITLE, vscode.ViewColumn.Beside, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [mediaOf(context)] });
  render(panel, context);
  return panel;
}

const WEB_URL_VAR = 'FEEGA_WEB_URL';
const RELAY_URL_VAR = 'FEEGA_RELAY_URL';
const ANY_PORT = 0;

function cloudPlatform(context: vscode.ExtensionContext, base: Platform): { platform: Platform; stopRemote: () => Promise<void> } {
  const remote = withRemoteEditor(base, () => editorServer(vscode.Uri.joinPath(mediaOf(context)).fsPath, ANY_PORT));
  const token = () => accountToken(base.account);
  const ports = cloudShare({ api: cloudApi({ base: process.env[WEB_URL_VAR], token }), relayUrl: process.env[RELAY_URL_VAR] ?? RELAY_URL, webUrl: process.env[WEB_URL_VAR], send: fetch, editorUrl: remote.editorUrl, peers: () => loadRuntime(policyOf(process.env), process.env) });
  return { platform: { ...base, ...remote.transport, share: ports.share, cloud: ports.cloud }, stopRemote: remote.stop };
}


const workspaceOf = (target?: vscode.Uri) => ((target && vscode.workspace.getWorkspaceFolder(target)) ?? vscode.workspace.workspaceFolders?.[0])?.uri.fsPath ?? null;

async function chosenRoot(target?: vscode.Uri): Promise<string | null> {
  const folder = (target && vscode.workspace.getWorkspaceFolder(target)) ?? vscode.workspace.workspaceFolders?.[0];
  if (!folder) {
    return null;
  }
  const workspace = folder.uri.fsPath;
  return chosenApp(target?.fsPath ?? workspace, workspace, diskTree, async (apps) => {
    const picked = await vscode.window.showQuickPick(apps, { placeHolder: 'Which app should Feega open?' });
    return picked?.app ?? null;
  });
}

async function open(context: vscode.ExtensionContext, target?: vscode.Uri) {
  const root = await chosenRoot(target);
  if (!root || !host) {
    vscode.window.showWarningMessage(`Feega: ${NO_APP_MESSAGE}`);
    return;
  }
  const route = target ? (routeOfFile(relative(root, target.fsPath)) ?? undefined) : undefined;
  await openRoot(context, root, workspaceOf(target) ?? root, route);
}

async function openRoot(context: vscode.ExtensionContext, root: string, workspace: string, route?: string) {
  if (!host) {
    return;
  }
  if (opened && opened.session.root() === root) {
    opened.panel.reveal();
    await opened.session.showRoute(route);
    return;
  }
  if (opened) {
    const SWITCH = 'Switch';
    const answer = await vscode.window.showInformationMessage(`Feega is open on ${basename(opened.session.root())}. Switch to ${basename(root)}?`, { modal: true }, SWITCH);
    if (answer !== SWITCH) {
      opened.panel.reveal();
      return;
    }
    opened.panel.dispose();
  }

  const panel = panelOf(context);
  const { platform, stopRemote } = cloudPlatform(context, vsCodePlatform(host, panel, befores));
  const session = inspectSession(platform, workspace, appOf(platform, workspace, root), route, kept);
  opened = { panel, session };
  panel.onDidDispose(() => {
    session.stop().then(stopRemote);
    opened = null;
  });
  await session.start();
}

const DASHBOARD_VIEW_TYPE = 'feegaInspect.dashboard';
const DASHBOARD_TITLE = 'Feega dashboard';
const HOME_WEBVIEW = 'home';

let dashboard: vscode.WebviewPanel | null = null;

const homeAsset = (panel: vscode.WebviewPanel, context: vscode.ExtensionContext, name: string) => panel.webview.asWebviewUri(vscode.Uri.joinPath(mediaOf(context), HOME_WEBVIEW, name)).toString();

async function pickFolder(): Promise<string | null> {
  const picked = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, canSelectMany: false, openLabel: 'Open', defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri });

  return picked?.[0]?.fsPath ?? null;
}

async function openDashboard(context: vscode.ExtensionContext) {
  if (dashboard) {
    dashboard.reveal();
    return;
  }

  const panel = vscode.window.createWebviewPanel(DASHBOARD_VIEW_TYPE, DASHBOARD_TITLE, vscode.ViewColumn.Active, { enableScripts: true, localResourceRoots: [mediaOf(context)] });
  dashboard = panel;
  panel.onDidDispose(() => {
    dashboard = null;
  });

  const edit = async (dir: string): Promise<EditResult> => {
    const root = await chosenApp(dir, dir, tree, async () => null);
    if (!root) {
      return { ok: false, reason: `No web app found in ${dir}.` };
    }
    await openRoot(context, root, dir);
    panel.dispose();

    return { ok: true };
  };

  const settingsText = () => readFile(desktopSettingsPath(process.platform, process.env, homedir()), 'utf8').catch(() => null);
  const landing = homeLanding({
    cwd: workspaceOf() ?? homedir(),
    home: homedir(),
    documents: join(homedir(), 'Documents'),
    rows: homeRowSource({ home: homedir(), settingsText, fs: nodeScanFs, now: Date.now, rules: SCAN, scanned: () => undefined }),
    edit,
    migrate: homeMigration(workspaceOf() ?? homedir()),
    scaffold: async (ask) => scaffoldProject({ ...ask, catalog: await catalogAt(__dirname) }, nodePorts(), () => undefined)
  });
  const answer = homeRequests({ landing, pickFolder });
  panel.webview.onDidReceiveMessage(async (request: PanelRequest) => {
    await panel.webview.postMessage(await answer(request));
  });
  panel.webview.html = homePanelHtml({ script: homeAsset(panel, context, 'vscode.js'), styles: HOME_STYLES.map((name) => homeAsset(panel, context, name)), cspSource: panel.webview.cspSource, nonce: randomBytes(16).toString('base64') });
}

async function openDir(context: vscode.ExtensionContext, dir: string) {
  const root = await chosenApp(dir, dir, diskTree, async () => null);
  if (!root) {
    vscode.window.showWarningMessage(`Feega: ${NO_APP_MESSAGE}`);
    return;
  }
  await openRoot(context, root, dir);
}

async function openFromUrl(context: vscode.ExtensionContext) {
  const workspace = workspaceOf();
  if (!workspace || !host) {
    vscode.window.showWarningMessage('Feega: open the folder of a web app first.');
    return;
  }
  const typed = await vscode.window.showInputBox({ prompt: 'Address of the running dev server', placeHolder: 'http://localhost:5173', validateInput: (text) => (urlOf(text) ? null : 'Enter a web address, e.g. http://localhost:5173') });
  const url = typed && urlOf(typed);
  if (!url) {
    return;
  }
  opened?.panel.dispose();

  const panel = panelOf(context);
  const { platform, stopRemote } = cloudPlatform(context, vsCodePlatform(host, panel, befores));
  const session = inspectSession(platform, workspace, appOf(platform, workspace, workspace), undefined, kept);
  opened = { panel, session };
  panel.onDidDispose(() => {
    session.stop().then(stopRemote);
    opened = null;
  });
  await session.attachUrl(url);
}

async function installPluginFromSource() {
  const source = await vscode.window.showInputBox({ prompt: 'Plugin to install', placeHolder: 'github:owner/repo@v1.0.0 or an npm package name', validateInput: (text) => (sourceOf(text) ? null : 'Use github:owner/repo[@tag] or an npm package name[@version]') });
  if (!source) {
    return;
  }
  const out = await installPlugin({ root: pluginsRoot(), fetch: httpFetcher(), approve: (review) => approveInModal(questionOf(review), 'Install') }, source);
  if (out.ok) {
    vscode.window.showInformationMessage(`Feega: installed ${out.id} ${out.version}`);
    return;
  }
  vscode.window.showErrorMessage(`Feega: ${out.reason}`);
}

let importOutput: vscode.OutputChannel | null = null;

const figmaImportUi = (): ImportUi => {
  const output = (importOutput ??= vscode.window.createOutputChannel('Feega import'));

  return {
    askUrl: async () => vscode.window.showInputBox({ prompt: 'Address of the Figma Sites site', placeHolder: 'https://name.figma.site', validateInput: (text) => (importUrlOf(text) ? null : IMPORT_URL_HINT) }),
    askParent: async () => (await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, canSelectMany: false, openLabel: 'Create the project here', defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri }))?.[0]?.fsPath,
    working: async (task) =>
      vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Feega: importing from Figma Sites' }, (progress) =>
        task((line) => {
          output.appendLine(line);
          progress.report({ message: line });
        })
      ),
    summary: (lines) => {
      output.appendLine('');
      lines.forEach((line) => output.appendLine(line));
    },
    done: (verdict, dir) => {
      const show = verdict === Verdict.Failed ? vscode.window.showWarningMessage : vscode.window.showInformationMessage;
      void show(`Feega: ${verdictMessage(verdict, dir)}`, 'Show summary').then((answer) => answer && output.show());
    },
    failed: (message) => {
      output.show();
      void vscode.window.showErrorMessage(`Feega: ${message}`);
    }
  };
};

const importFigmaSites = (context: vscode.ExtensionContext) => importFromFigmaSites({ ui: figmaImportUi(), run: runImport, open: (dir) => openDir(context, dir) });

const COMMANDS: Record<Command, (context: vscode.ExtensionContext, target?: vscode.Uri) => unknown> = {
  [Command.Open]: open,
  [Command.DesignFolder]: open,
  [Command.DesignPage]: open,
  [Command.OpenFromUrl]: openFromUrl,
  [Command.InstallPlugin]: installPluginFromSource,
  [Command.ImportFigmaSites]: importFigmaSites,
  [Command.OpenDashboard]: openDashboard,
  [Command.OpenDashboardHere]: openDashboard
};

function settingsChanged(e: vscode.ConfigurationChangeEvent) {
  if (e.affectsConfiguration(DEV_PLUGINS_SETTING)) {
    void opened?.session.pluginsChanged();
  }
  if (!e.affectsConfiguration(SECTION)) {
    return;
  }
  opened?.session.settingsChanged();
  opened?.session.usageChanged();
}

export function activate(context: vscode.ExtensionContext) {
  const home = homedir();
  const keys = new Map<string, string>();
  let browser: Awaited<ReturnType<typeof defaultBrowser>> | undefined;
  let cookiesStopped = false;
  setOauthCookies(async (hostname) => {
    if (cookiesStopped) {
      return null;
    }
    if (browser === undefined) {
      browser = await defaultBrowser(home);
    }
    if (!browser) {
      return null;
    }
    const found = await readSignIn({
      home,
      browser,
      hostname,
      password: keychainPassword,
      keys: { get: async (service) => keys.get(service) ?? null, set: async (service, key) => void keys.set(service, key), drop: async (service) => void keys.delete(service) }
    });
    if ('problem' in found) {
      if (found.problem === Problem.KeychainRefused || found.problem === Problem.FullDiskAccess) {
        cookiesStopped = true;
      }
      return null;
    }

    return found.cookies;
  });
  setOauthReady(() => {
    const link = editorOauthLink(vscode.env.uriScheme);
    opened?.panel.reveal();
    if (link) {
      void vscode.env.openExternal(vscode.Uri.parse(link));
    }
  });
  const output = vscode.window.createOutputChannel(`${TITLE}: dev server`);
  host = { context, output, launcher: join(context.extensionPath, 'dist', 'launcher'), openFolder: (dir) => openDir(context, dir) };
  context.subscriptions.push(
    output,
    ...Object.values(Command).map((id) => vscode.commands.registerCommand(id, (target?: vscode.Uri) => COMMANDS[id](context, target))),
    vscode.workspace.onDidChangeConfiguration(settingsChanged),
    vscode.window.onDidChangeWindowState((state) => (state.focused ? opened?.session.back() : opened?.session.away())),
    vscode.env.onDidChangeTelemetryEnabled(() => opened?.session.usageChanged()),
    beforeProvider(befores),
    vscode.window.registerTreeDataProvider(HOME_VIEW, { getTreeItem: (item: vscode.TreeItem) => item, getChildren: () => [] }),
    vscode.window.registerUriHandler({
      handleUri: (uri) => {
        if (uri.path === SIGN_IN_PATH) {
          void signInFromUri(uri.query);
        }
        if (uri.path === EDITOR_OAUTH_PATH) {
          opened?.panel.reveal();
        }
      }
    })
  );
  void killOrphans(context.workspaceState);
  devReload(context, () => opened && render(opened.panel, context));

  return {
    url: () => opened?.session.url() ?? null,
    pick: (x: number, y: number) => opened?.session.pick(x, y) ?? Promise.resolve(null),
    edit: (ask: EditAsk) => opened?.session.edit(ask) ?? null,
    close: () => opened?.panel.dispose(),
    undo: () => opened?.session.undo() ?? null,
    change: (row: string, value: string) => opened?.session.change(row, value)
  };
}

export async function deactivate() {
  await opened?.session.stop();
  kept.stopAll();
}
