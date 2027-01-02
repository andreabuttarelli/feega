import { runsDirOf } from './agent-runs/detached/run-files';
import { publishLocal } from './local-bridge/publish';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import * as vscode from 'vscode';
import { FileShow, type HostMessage, type Source } from '../messages';
import { SettingKey, settingsWith } from '../settings';
import { Column, openTarget, revealColumn } from './open-source';
import { accountToken, extensionAccount } from './account';
import { CLOUD_BASE, cloudApi } from './cloud-api';
import { IMAGE_EXTENSIONS } from './image-copy';
import { cleanFileName } from './save-file';
import { nodeGit } from './node-git';
import { gitRepo } from './git-session/git-cli';
import { gitWorktrees } from './agent-runs/git-worktrees';
import { WorktreeKind } from './agent-runs/worktrees';
import { gitEditTrees } from './edit-destination/git-edit-trees';
import { catalogFile } from './library';
import { pluginsRoot } from '@feega/plugin-store/registry';
import { machineAgents } from './agents';
import { deviceOnboardingStore, eachProjectStore, globalStateOnboardingStore } from './onboarding';
import { fileProfileStore } from './profile-store';
import { globalStateSupportStore } from './support';
import { WATCHED, relativeOf, type Watch } from './file-watch';
import { AlertKind, type AlertPort } from './ai/agent-alert';
import { Command } from './commands';
import type { NudgePort } from './report-nudge';
import type { Platform } from './platform';
import { HintSurface, nodeHintFs } from './skill-hint';
import { changelogFile, globalStateNoticeStore, subscribeAt } from './whats-new';
import { deviceDimsOf, nodeMachine } from './device-dims';
import { nodeDeviceId } from './device-id';
import { hostOf } from '../sources';
import { automated, Device, editorOf, globalStateFirstEdit, globalStateInstallStore, installOf, optedOut, type UsageHost } from './usage';

const BEFORE_SCHEME = 'feega-before';

const COLUMNS: Record<Column, vscode.ViewColumn> = { [Column.First]: vscode.ViewColumn.One, [Column.Beside]: vscode.ViewColumn.Beside };

const WEB_URL_VAR = 'FEEGA_WEB_URL';
const OPEN_ACTION = 'Open';

let reportItem: vscode.StatusBarItem | undefined;

function reportBadge(context: vscode.ExtensionContext, count: number) {
  if (!reportItem) {
    reportItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right);
    reportItem.command = Command.Open;
    reportItem.tooltip = 'Things to improve in this project. Open Feega.';
    context.subscriptions.push(reportItem);
  }
  reportItem.text = `Feega: ${count}`;
  if (count > 0) {
    reportItem.show();
    return;
  }
  reportItem.hide();
}
const SKILL_HINT_NEVER = 'feegaInspect.skillHintNever';

export const DEV_PLUGINS_SETTING = 'feegaInspect.plugins.dev';

export const approveInModal = async (question: string, yes: string) => (await vscode.window.showWarningMessage(question, { modal: true }, yes)) === yes;

const config = () => vscode.workspace.getConfiguration();

export type VsCodeHost = { context: vscode.ExtensionContext; output: vscode.OutputChannel; launcher: string; openFolder?: (dir: string) => Promise<unknown> };

export type PanelLike = Pick<vscode.WebviewPanel, 'viewColumn' | 'visible' | 'reveal'> & { webview: Pick<vscode.Webview, 'postMessage' | 'onDidReceiveMessage'> };

export const vsCodeUsage = (context: vscode.ExtensionContext): UsageHost => ({
  identity: () => ({
    ...installOf(globalStateInstallStore(context.globalState)),
    version: String(context.extension.packageJSON.version),
    editor: editorOf(vscode.env.appName),
    host: hostOf({ appName: vscode.env.appName, uriScheme: vscode.env.uriScheme, appHost: vscode.env.appHost }),
    os: process.platform,
    arch: process.arch,
    device: vscode.env.uiKind === vscode.UIKind.Web ? Device.Web : Device.Desktop,
    deviceId: nodeDeviceId()
  }),
  device: () => deviceDimsOf(nodeMachine(), vscode.version),
  enabled: () =>
    !automated(process.env) && !optedOut(process.env) && context.extensionMode !== vscode.ExtensionMode.Test && vscode.env.isTelemetryEnabled && config().get(SettingKey.Telemetry, true) === true,
  firstEdit: globalStateFirstEdit(context.globalState)
});

export const vsCodeWatch: Watch = (root, changed) => {
  const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, '**/*'));
  const seen = (uri: vscode.Uri) => {
    if (WATCHED(relativeOf(root, uri.fsPath))) {
      changed();
    }
  };
  const subscriptions = [watcher.onDidCreate(seen), watcher.onDidChange(seen), watcher.onDidDelete(seen)];
  return { dispose: () => [...subscriptions, watcher].forEach((d) => d.dispose()) };
};

export function vsCodePlatform(host: VsCodeHost, panel: PanelLike, befores: Map<string, string>): Platform {
  const { context, output } = host;

  async function openSource(root: string, at: Source) {
    const target = openTarget(root, at, panel.viewColumn);
    try {
      const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(target.path));
      const position = new vscode.Position(target.line, target.col);
      const end = new vscode.Position(target.endLine, target.endLine === target.line ? target.col : Number.MAX_SAFE_INTEGER);
      await vscode.window.showTextDocument(doc, { viewColumn: COLUMNS[target.column], preserveFocus: false, selection: new vscode.Range(position, end) });
    } catch {
      void vscode.window.showErrorMessage(`Feega: cannot open ${target.path}`);
    }
  }

  async function revealSource(root: string, at: Source) {
    const column = revealColumn(panel.viewColumn, vscode.window.tabGroups.all.map((group) => group.viewColumn));
    if (column === null) {
      return;
    }
    const target = openTarget(root, at, panel.viewColumn);
    try {
      const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(target.path));
      const start = new vscode.Position(target.line, target.col);
      const end = new vscode.Position(target.line, Number.MAX_SAFE_INTEGER);
      await vscode.window.showTextDocument(doc, { viewColumn: column, preserveFocus: true, preview: true, selection: new vscode.Range(start, end) });
    } catch {
      return;
    }
  }

  const SHOW_COMMAND: Record<FileShow, string> = { [FileShow.Reveal]: 'revealFileInOS', [FileShow.Open]: 'vscode.open' };

  const showFile = (path: string, how: FileShow) => vscode.commands.executeCommand(SHOW_COMMAND[how], vscode.Uri.file(path));

  async function saveFile(ask: { name: string; data: string }): Promise<{ ok: true; file: string } | { ok: false; cancelled?: true; reason?: string }> {
    const name = cleanFileName(ask.name);
    const suggested = join(homedir(), 'Downloads', name);
    const picked = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.file(suggested), saveLabel: 'Save' });
    if (!picked) {
      return { ok: false, cancelled: true };
    }
    try {
      await vscode.workspace.fs.writeFile(picked, Buffer.from(ask.data, 'base64'));

      return { ok: true, file: picked.fsPath };
    } catch {
      return { ok: false, reason: `Could not save ${name}.` };
    }
  }

  async function showDiff(path: string, before: string) {
    const key = `${befores.size}${path}`;
    befores.set(key, before);
    const left = vscode.Uri.from({ scheme: BEFORE_SCHEME, path, query: key });
    await vscode.commands.executeCommand('vscode.diff', left, vscode.Uri.file(path), `${path.split('/').pop()} (before ↔ now)`);
  }

  async function pickImage() {
    const [uri] = (await vscode.window.showOpenDialog({ canSelectMany: false, openLabel: 'Use image', filters: { Images: IMAGE_EXTENSIONS } })) ?? [];
    return uri ? { name: basename(uri.fsPath), bytes: await vscode.workspace.fs.readFile(uri) } : null;
  }

  const account = extensionAccount(
    {
      get: (key) => context.secrets.get(key),
      delete: (key) => context.secrets.delete(key)
    },
    process.env
  );
  const accountApi = cloudApi({ base: process.env[WEB_URL_VAR], token: () => accountToken(account) });

  const alertWindows: Record<AlertKind, (text: string, action: string) => Thenable<string | undefined>> = {
    [AlertKind.Finished]: (text, action) => vscode.window.showInformationMessage(text, action),
    [AlertKind.Permission]: (text, action) => vscode.window.showWarningMessage(text, action)
  };

  const alerts: AlertPort = {
    looking: () => panel.visible && vscode.window.state.focused,
    show: async (alert) => {
      const clicked = (await alertWindows[alert.kind](`Feega: ${alert.title}. ${alert.text}`, OPEN_ACTION)) === OPEN_ACTION;
      if (clicked) {
        panel.reveal(undefined, false);
      }
      return clicked;
    },
    clear: () => undefined
  };

  const report: NudgePort = {
    badge: (count) => reportBadge(context, count),
    nudge: async (text) => {
      if ((await vscode.window.showInformationMessage(text, OPEN_ACTION)) === OPEN_ACTION) {
        panel.reveal(undefined, false);
      }
    }
  };

  return {
    version: String(context.extension.packageJSON.version),
    launcher: host.launcher,
    send: (message) => panel.webview.postMessage(message),
    receive: (handle) => void panel.webview.onDidReceiveMessage((message: HostMessage) => handle(message)),
    settings: () => settingsWith((row) => config().get(row.key, row.fallback)),
    setSetting: async (key, value) => config().update(key, value, vscode.ConfigurationTarget.Global),
    stored: (key) => context.workspaceState.get(key),
    store: async (key, value) => context.workspaceState.update(key, value),
    log: (line) => output.append(line),
    showLogs: () => output.show(true),
    openSource,
    copyText: async (text) => vscode.env.clipboard.writeText(text),
    revealSource,
    showFile,
    saveFile,
    showDiff,
    confirm: approveInModal,
    remoteWrite: (path) => approveInModal(`A remote agent wants to change ${path} on this computer.`, 'Allow'),
    chooseApp: async (apps, workspace) => {
      const items = apps.map((app) => ({ label: app || basename(workspace), description: app || 'workspace root', app }));
      return (await vscode.window.showQuickPick(items, { placeHolder: 'Which app should Feega open?' }))?.app ?? null;
    },
    chooseScript: async (scripts, app) => vscode.window.showQuickPick(scripts, { placeHolder: `Which script starts ${app}?` }).then((picked) => picked ?? null),
    openExternal: (url) => vscode.env.openExternal(vscode.Uri.parse(url)),
    openSettings: (key) => vscode.commands.executeCommand('workbench.action.openSettings', key),
    sourceControl: () => vscode.commands.executeCommand('workbench.view.scm'),
    git: (at) => nodeGit(at),
    sessionRepo: (at) => gitRepo(at),
    agentWorktrees: (at) => gitWorktrees(at),
    peeks: (at) => gitWorktrees(at),
    editWorktrees: (at) => gitWorktrees(at, process.env, WorktreeKind.Edit),
    editTrees: (at) => gitEditTrees(at),
    openProject: host.openFolder,
    notify: (text) => vscode.window.showInformationMessage(`Feega: ${text}`),
    warn: async (text, action) => (await vscode.window.showWarningMessage(`Feega: ${text}`, ...(action ? [action] : []))) === action,
    alerts,
    report,
    pickImage,
    library: catalogFile(join(dirname(host.launcher), 'library.json')),
    watchFiles: vsCodeWatch,
    proFiles: (id, framework) => cloudApi({ base: process.env[WEB_URL_VAR], token: () => accountToken(account) }).libraryPro(id, framework),
    account,
    projects: accountApi,
    carry: accountApi.carry,
    teams: accountApi,
    onboarding: eachProjectStore(deviceOnboardingStore(globalStateOnboardingStore(context.globalState))),
    profile: fileProfileStore(),
    notices: { store: globalStateNoticeStore(context.globalState), entries: changelogFile(join(dirname(host.launcher), 'changelog.json')), subscribe: subscribeAt(process.env[WEB_URL_VAR] ?? CLOUD_BASE) },
    support: globalStateSupportStore(context.globalState),
    localBridge: publishLocal,
    secrets: context.secrets,
    iconsDir: join(context.globalStorageUri.fsPath, 'browser-icons'),
    adapterDir: join(context.globalStorageUri.fsPath, 'adapters'),
    runsDir: runsDirOf(),
    chatImagesDir: join((context.storageUri ?? context.globalStorageUri).fsPath, 'chat-images'),
    dictationDir: join(context.globalStorageUri.fsPath, 'dictation'),
    dictationApp: join(context.extensionPath, 'dist', 'dictation', 'Feega Dictation.app'),
    backupHome: homedir(),
    flowsCacheDir: join((context.storageUri ?? context.globalStorageUri).fsPath, 'flows-cache'),
    agents: () => machineAgents(vscode.env.appName, vscode.extensions.all.map((extension) => extension.id.toLowerCase())),
    usage: vsCodeUsage(context),
    skillHint: { fs: nodeHintFs, home: homedir(), surface: HintSurface.Panel, never: () => context.globalState.get(SKILL_HINT_NEVER) === true, setNever: async () => context.globalState.update(SKILL_HINT_NEVER, true) },
    plugins: { root: pluginsRoot(), dev: () => config().get<string[]>(DEV_PLUGINS_SETTING, []), approve: approveInModal }
  };
}

export const beforeProvider = (befores: Map<string, string>) =>
  vscode.workspace.registerTextDocumentContentProvider(BEFORE_SCHEME, { provideTextDocumentContent: (uri) => befores.get(uri.query) ?? '' });
