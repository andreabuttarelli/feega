import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Catalog } from '@feega/plugin-api/external';
import { NoticeLevel, PluginState, type DryRunReport } from '@feega/plugin-api/protocol';
import { catalogOf } from '@feega/plugin-store/catalog';
import { httpFetcher, type Fetcher } from '@feega/plugin-store/fetcher';
import { installPlugin, removePlugin } from '@feega/plugin-store/install';
import { checkProjectPlugin, projectPluginId, projectPluginsDir, PROJECT_PLUGINS_DIR, readFolder, type Checked } from '@feega/plugin-store/project';
import { approve as approveIn, readRegistry, setEnabled, writeRegistry } from '@feega/plugin-store/registry';
import { questionOf } from '@feega/plugin-store/review';
import { watchPlugins, type Watch } from '@feega/plugin-store/watch';
import { ToView, type ViewMessage } from '../messages';
import { watchUnder } from './variants-watch';

const INSTALL_LABEL = 'Install';
const TERMINAL_INSTALL = 'Install it from the terminal: npx feega plugin add';
const NOTICES_KEPT = 100;
const DRY_RUN_MS = 15_000;

export enum Standing {
  Running = 'running',
  NotLoaded = 'not-loaded',
  WaitingForApproval = 'waiting-for-approval',
  ChangedWaitingForApproval = 'changed-waiting-for-approval',
  Stopped = 'stopped',
  Missing = 'missing'
}

export type PluginsHost = { root: string; dev: () => string[]; project?: string; approve?: (question: string, yes: string) => Promise<boolean> };

export type DryRun = (manifest: unknown, code: string) => Promise<DryRunReport>;

export type PluginsDeps = {
  host: PluginsHost;
  post: (message: ViewMessage) => unknown;
  notify: (text: string) => unknown;
  fetch?: Fetcher;
  watch?: Watch;
  onInstalled?: () => void;
  dry?: DryRun;
};

type Notice = { level: string; text: string };

export type Status = { id: string; standing: Standing; words: string[]; problems: string[]; console: Notice[] };

export type Approved = { ok: true } | { ok: false; reason: string };

export const NO_DRY_RUN = 'the editor is not drawn yet, so the dry run could not start';

export function dryRunLink(post: (message: ViewMessage) => unknown, setTimer: typeof setTimeout = setTimeout) {
  let next = 0;
  const waiting = new Map<number, (report: DryRunReport) => void>();
  return {
    ask: (manifest: unknown, code: string): Promise<DryRunReport> =>
      new Promise((resolve) => {
        const request = ++next;
        const fail = () => (waiting.delete(request), resolve({ problems: [NO_DRY_RUN], proposals: [], sections: [], handles: 0, notified: [], console: [] }));
        const timer = setTimer(fail, DRY_RUN_MS);
        waiting.set(request, (report) => (clearTimeout(timer), resolve(report)));
        post({ kind: ToView.PluginDryRun, request, manifest: manifest as never, code });
      }),
    done: (request: number, report: DryRunReport) => {
      waiting.get(request)?.(report);
      waiting.delete(request);
    }
  };
}

export function pluginsSession({ host, post, notify, fetch = httpFetcher(), watch, onInstalled, dry }: PluginsDeps) {
  let stopWatching: (() => void) | null = null;
  let firstPlugin: { dispose: () => void } | null = null;
  let catalog: Catalog | null = null;
  const notices = new Map<string, Notice[]>();
  const standing = new Map<string, Standing>();

  const watched = () => [...host.dev(), ...(host.project ? [projectPluginsDir(host.project)] : [])];

  async function show() {
    const untouched = host.project && !existsSync(join(host.project, dirname(PROJECT_PLUGINS_DIR)));
    if (untouched) {
      firstPlugin ??= watchUnder(PROJECT_PLUGINS_DIR)(host.project!, () => (firstPlugin?.dispose(), (firstPlugin = null), void show()));
    }
    host.project && !untouched && mkdirSync(projectPluginsDir(host.project), { recursive: true });
    untouched || (stopWatching ??= watchPlugins({ root: host.root, dev: watched(), onChange: () => void show(), watch }));
    catalog = await catalogOf({ root: host.root, dev: host.dev(), project: host.project });
    await post({ kind: ToView.Plugins, catalog, canInstall: host.approve !== undefined });
  }

  async function enable(id: string, enabled: boolean) {
    writeRegistry(host.root, setEnabled(readRegistry(host.root), id, enabled));
    await show();
  }

  async function remove(id: string) {
    const out = await removePlugin(host.root, id);
    if (!out.ok) {
      notify(out.reason);
    }
    await show();
  }

  async function install(source: string) {
    const { approve } = host;
    if (!approve) {
      notify(`${TERMINAL_INSTALL} ${source}`);
      return;
    }
    const out = await installPlugin({ root: host.root, fetch, approve: (review) => approve(questionOf(review), INSTALL_LABEL) }, source);
    if (out.ok) {
      onInstalled?.();
    }
    notify(out.ok ? `Installed ${out.id} ${out.version}` : out.reason);
    await show();
  }

  async function approveProject(id: string, hash: string): Promise<Approved> {
    const { project } = host;
    const waiting = catalog?.pending.find((one) => one.id === id);
    if (!project || !waiting) {
      return { ok: false, reason: `${id} is not waiting for approval` };
    }
    if (waiting.hash !== hash) {
      return { ok: false, reason: `${id} changed after you looked at it, review it again` };
    }
    writeRegistry(host.root, approveIn(readRegistry(host.root), project, id, { hash, permissions: waiting.words }));
    await show();
    return { ok: true };
  }

  function noticed(plugin: string, level: NoticeLevel | PluginState, text: string) {
    if (level === PluginState.Loaded) {
      standing.set(plugin, Standing.Running);
      return;
    }
    if (level === NoticeLevel.Stopped) {
      standing.set(plugin, Standing.Stopped);
    }
    notices.set(plugin, [...(notices.get(plugin) ?? []), { level, text }].slice(-NOTICES_KEPT));
  }

  function standingOf(id: string): Standing {
    const waiting = catalog?.pending.find((one) => one.id === id);
    if (waiting) {
      return waiting.changed ? Standing.ChangedWaitingForApproval : Standing.WaitingForApproval;
    }
    if (!catalog?.plugins.some((one) => one.id === id)) {
      return Standing.Missing;
    }
    return standing.get(id) ?? Standing.NotLoaded;
  }

  async function status(name: string): Promise<Status> {
    const id = projectPluginId(name);
    const waiting = catalog?.pending.find((one) => one.id === id);
    return { id, standing: standingOf(id), words: waiting?.words ?? catalog?.plugins.find((one) => one.id === id)?.words ?? [], problems: catalog?.problems.filter((problem) => problem.includes(`${name}:`) || problem.includes(`/${name}:`)) ?? [], console: notices.get(id) ?? [] };
  }

  async function check(name: string): Promise<{ checked: Checked; dryRun: DryRunReport | null }> {
    const { project } = host;
    if (!project) {
      return { checked: { ok: false, problems: ['no project is open'] }, dryRun: null };
    }
    const checked = await checkProjectPlugin(project, name);
    const folder = checked.ok && dry ? await readFolder(join(projectPluginsDir(project), name)) : null;
    return { checked, dryRun: folder?.ok && dry ? await dry(folder.manifest, folder.code) : null };
  }

  function restart() {
    stopWatching?.();
    stopWatching = null;
    return show();
  }

  return { show, enable, remove, install, restart, approveProject, noticed, status, check, stop: () => (firstPlugin?.dispose(), stopWatching?.()) };
}

export type PluginsSession = ReturnType<typeof pluginsSession>;
