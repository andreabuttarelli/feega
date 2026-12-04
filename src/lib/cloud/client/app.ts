import type { Vivari, FileSystemTree } from '@vivari/core';
import { byId } from './root';
import { accountMessageOf, cloudStateOf, onCloudAction, onEditorSignOut, type CloudHandlers } from './cloud-actions';
import { CloudAction } from '../../../../inspect/src/messages';
import { DASHBOARD_PATH } from '$lib/settings/paths';
import { bootCloudVm } from '../vm';
import { CLOUD_API, COMMIT_HEADER } from './api-paths';
import { editorBundle, forgetEditorBundle } from './editor-bundle';
import { ACCESS_EVENT, PHASE_EVENT } from './boot-view';
import { deepLinkOf } from './deeplink';
import { projectPathOf } from '$lib/projects/paths';
import { LOGIN_PATH } from '$lib/dashboard/answers';
import { joinRoom, type FromRoom, type RoomLink } from './room';
import { repoFilesOf } from './repo-files';
import { changesOf, patchOf } from './patch';
import { othersOf, selectionOf, type Room } from './presence';
import { shared, writesLedger } from './coedit';
import { vmLockfile } from './lockfile';
import { EXIT_EVENT, watchExit } from './dev-exit';
import { PrefixKept, sveltekitInVm, sveltekitOutOfVm } from './sveltekit';
import { prefixOf } from './preview-base';
import { nextInVm, nextOutOfVm } from './nextjs';
import { repoOf } from './picker';
import { cloudProjectSync } from './project-sync';
import { framedPreviewOf } from './preview-url';
import { browserStore, depCache, depKeyOf, restoredOrFresh } from './depcache';
import { envNoticeOf } from './env-notice';
import { NETLIFY_DOWNLOADER, withoutDenoDownload, CJS_BROKEN, INLANG_IMPORT_PLUGINS, KIT_SYNC_UTILS, PATCHES_VERSION, esmEntryOf, peerConflictIn, syncFailureOf, syncStepsOf, withPluginsFromFile, withoutAwaitedVersion } from './after-install';
import { buildPlanOf, uploadOf } from './client-preview';
import { prefetcher } from './prefetch';
import { browserHost, saveWhenIdle } from './idle-save';
import { startedLine } from './phase-log';
import { vmSlot } from './vm-slot';
import { mountFresh } from './fresh-mount';
import { causeLine, causeOf, FAILURE_EVENT, Refusal } from './boot-error';
import { bootWithRepair, type Report } from './boot-repair';
import { bootReportOf, browserMemory, crashReportOf, markOpened, temperatureOf } from './boot-report';
import { CRASH_EVENT, type Explained } from './crash-screen';
import { Entry, browserTrailMemory, clearTrail, entryFor, grantRetry, leaveTrail, settled, takeStaleTrail } from './crash-trail';
import { devServerUp, firstStart } from './first-start';
import { browserBudget, keepsDeps } from './memory-budget';
import { detached, onlyText } from './text-files';
import { tailOf } from './dev-exit';
import { browserStorage, wipeStorage } from './stale-storage';

type Files = Record<string, string>;
type Bytes = Record<string, Uint8Array>;
type Opened = { repo: string; ref: string; commit: string | null };
type Account = { signIn: string };
type Joined = { link: RoomLink; id: string };
type PeersMessage = Extract<FromRoom, { kind: 'peers' }>;
type WriteMessage = Extract<FromRoom, { kind: 'write' }>;
type Pkg = Parameters<typeof syncStepsOf>[0] & { bin?: string | Record<string, string> };
type Answer = { preview?: unknown; error?: string };

const APP_DIR = '/app';
const FEEGA_DIR = '/feega';
const EDITOR_PORT = 4000;
const NPM_LOCKFILE = 'package-lock.json';
const BUILD_OUTPUT = ['.svelte-kit', '.next', 'dist', '.vite'];
const NODE_MODULES = `${APP_DIR}/node_modules`;
const DEV_CACHES = ['.vite', '.cache'];
const MB = 1024 * 1024;
const FEEGA_ENV = { FEEGA_VM_PREVIEW: `${location.origin}/preview/{port}/`, FEEGA_TELEMETRY: '0' };

const Phase = {
  Idle: 'idle',
  Booting: 'booting the VM',
  Fetching: 'fetching the repository',
  Installing: 'installing dependencies',
  Restoring: 'restoring dependencies',
  Repairing: 'Repairing Feega Cloud…',
  Starting: 'starting Feega',
  Ready: 'ready',
  Failed: 'failed',
  Exited: 'exited',
  Crashed: 'crashed'
};

const RESTING_PHASES = [Phase.Idle, Phase.Failed, Phase.Exited, Phase.Crashed];
const IDLE_READY_MS = 60_000;
const KEEPING_DEPS = 'keeping dependencies';

const $ = byId;
const editor = $<HTMLIFrameElement>('editor');
const timings: Record<string, number> = {};
const started = performance.now();
const SignIn = { Unavailable: 'unavailable', SignedOut: 'signed-out', SignedIn: 'signed-in' };
const SELECTED = 'selected';
const PEERS = 'peers';
const CLOUD_STATE = 'cloud-state';
const COMPUTER = 'computer';
const SHARE_EVERY_MS = 1500;
const ClientPreviewKind = { Ask: 'client-preview', Revoke: 'client-preview-revoke', Answer: 'client-preview-answer' };
const TEXT_ASSET = /\.(js|mjs|css)$/;
const OCTET_STREAM = 'application/octet-stream';
const FIRST_START_MS = 15_000;
const FIRST_START_POLL_MS = 500;
const DEV_SERVER_MS = 90_000;
const ASSET_VERSION = String(import.meta.env.VITE_CLOUD_ASSET_VERSION);

let original: Files = {};
let mounted: Bytes = {};
let opened: Opened = { repo: '', ref: '', commit: null };
let account: Account = { signIn: SignIn.Unavailable };
let vm: Vivari;
const deps = depCache(browserStore());

const cloud: {
  timings: Record<string, number>;
  phase: () => string | null;
  vm: () => Vivari;
  original: () => Files;
  room?: Room;
  patch?: string;
  account?: Account;
  open?: (input: string, link?: { room?: string }) => Promise<void>;
  retry?: (input: string, link?: { room?: string }) => Promise<void>;
  prefetch?: (input: string) => void;
  setUser?: (email: string) => void;
} = { timings, phase: () => $('phase').textContent, vm: () => vm, original: () => original };

(window as unknown as { feegaCloud: typeof cloud }).feegaCloud = cloud;

function log(text: string) {
  $('log').textContent += text.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');
  $('log').scrollTop = $('log').scrollHeight;
}

function mark(step: string) {
  timings[step] = Math.round(performance.now() - started);
}

const trailMemory = browserTrailMemory();
const booting = { repo: '', attempt: 1 };

function leaveStage(stage: string) {
  if (!booting.repo) {
    return;
  }

  leaveTrail(trailMemory, { stage, repo: booting.repo, at: Date.now(), assetVersion: ASSET_VERSION, attempt: booting.attempt });
}

function enter(phase: string) {
  RESTING_PHASES.includes(phase) ? clearTrail(trailMemory) : leaveStage(phase);
  timings[phase] = Math.round(performance.now() - started);
  $('phase').textContent = phase;
  window.dispatchEvent(new CustomEvent(PHASE_EVENT, { detail: phase }));
  log(`\n[${phase}] +${timings[phase]}ms\n`);
}

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

function treeOf(files: Bytes | Record<string, string>): FileSystemTree {
  const root: FileSystemTree = {};
  for (const [path, contents] of Object.entries(files)) {
    const parts = path.split('/');
    const name = parts.pop() as string;
    let dir = root;
    for (const part of parts) {
      dir[part] ??= { directory: {} };
      dir = (dir[part] as { directory: FileSystemTree }).directory;
    }
    dir[name] = { file: { contents } };
  }

  return root;
}

const bytesByPath = (files: Files) => Object.fromEntries(Object.entries(files).map(([path, base64]) => [path, bytesOf(base64)]));

const textByPath = (files: Bytes) => Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, new TextDecoder().decode(bytes)]));

function installable(bytes: Bytes): Bytes {
  const lock = bytes[NPM_LOCKFILE] && vmLockfile(new TextDecoder().decode(bytes[NPM_LOCKFILE]));
  const { [NPM_LOCKFILE]: _, ...rest } = bytes;

  return lock ? { ...rest, [NPM_LOCKFILE]: new TextEncoder().encode(lock) } : rest;
}

const HTTP_FORBIDDEN = 403;
const HTTP_UNAVAILABLE = 503;

async function refusal(response: Response) {
  const text = await response.text();
  if (response.status === HTTP_FORBIDDEN) {
    window.dispatchEvent(new CustomEvent(ACCESS_EVENT, { detail: JSON.parse(text) }));
  }

  return text;
}

async function fetched(url: string) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Refusal(response.status, await refusal(response));
  }

  return response;
}

const json = async (url: string) => (await fetched(url)).json();

async function repoAt(repo: string, ref: string) {
  const response = await fetched(`${CLOUD_API.repo}?${new URLSearchParams({ repo, ref })}`);

  return { files: await repoFilesOf(response.body as ReadableStream<Uint8Array>), commit: response.headers.get(COMMIT_HEADER) || null };
}

async function run(command: string, args: string[], cwd: string, env: Record<string, string> = {}) {
  const proc = await vm.spawn(command, args, { cwd, env });
  proc.output.pipeTo(new WritableStream({ write: log }));
  return proc;
}

const INSTALL_ARGS = ['install', '--no-audit', '--no-fund', '--ignore-scripts'];

async function install() {
  const logged = $('log').textContent ?? '';
  let code = await (await run('npm', INSTALL_ARGS, APP_DIR)).exit;
  const output = ($('log').textContent ?? '').slice(logged.length);
  if (code !== 0 && peerConflictIn(output)) {
    log('\npeer dependency conflict, retrying with --legacy-peer-deps\n');
    code = await (await run('npm', [...INSTALL_ARGS, '--legacy-peer-deps'], APP_DIR)).exit;
  }

  if (code !== 0) {
    throw new Error(`npm install exited with ${code}`);
  }
}

const readJson = async (path: string) => JSON.parse(await vm.fs.readFile(path, 'utf-8'));

const installedPath = (pkg: string) => `${APP_DIR}/node_modules/${pkg}/package.json`;

async function useEsmEntries() {
  for (const pkg of CJS_BROKEN) {
    const patched = esmEntryOf(await readJson(installedPath(pkg)).catch(() => ({})));
    if (patched) {
      await vm.fs.writeFile(installedPath(pkg), JSON.stringify(patched));
    }
  }
}

async function awaitNoVersion() {
  const path = `${APP_DIR}/node_modules/${KIT_SYNC_UTILS}`;
  const patched = withoutAwaitedVersion(await vm.fs.readFile(path, 'utf-8').catch(() => ''));
  if (patched) {
    await vm.fs.writeFile(path, patched);
  }
}

async function skipDenoDownload() {
  const path = `${APP_DIR}/node_modules/${NETLIFY_DOWNLOADER}`;
  const patched = withoutDenoDownload(await vm.fs.readFile(path, 'utf-8').catch(() => ''));
  if (patched) {
    await vm.fs.writeFile(path, patched);
  }
}

async function loadPluginsFromFile() {
  const path = `${APP_DIR}/node_modules/${INLANG_IMPORT_PLUGINS}`;
  const patched = withPluginsFromFile(await vm.fs.readFile(path, 'utf-8').catch(() => ''));
  if (patched) {
    await vm.fs.writeFile(path, patched);
  }
}

async function syncFramework(app: Pkg) {
  for (const step of syncStepsOf(app)) {
    const installed = await readJson(installedPath(step.pkg));
    const entry = typeof installed.bin === 'string' ? installed.bin : installed.bin[step.bin];
    const failure = syncFailureOf(step, await (await run('node', [`${APP_DIR}/node_modules/${step.pkg}/${entry}`, ...step.args], APP_DIR)).exit);
    if (failure) {
      throw failure;
    }
  }
}

async function afterInstall() {
  const app = await readJson(`${APP_DIR}/package.json`);
  await useEsmEntries();
  await awaitNoVersion();
  await skipDenoDownload();
  await loadPluginsFromFile();
  await syncFramework(app);
}

function keepAppPrefix() {
  const kept = new Set<number>();
  vm.on('port', (port: number) => {
    if (port === EDITOR_PORT || kept.has(port)) {
      return;
    }
    kept.add(port);
    vm.internal.setKeepPrefixPorts([...kept]);
  });
}

async function restoreDeps(bytes: Uint8Array) {
  await vm.restore(bytes, { mountPoint: NODE_MODULES });
  await syncFramework(await readJson(`${APP_DIR}/package.json`));
}

async function installFresh() {
  await install();
  mark('installed');
  await afterInstall();
}

async function keepDeps(key: string) {
  leaveStage(KEEPING_DEPS);
  const bytes = await vm.snapshot(NODE_MODULES, { exclude: DEV_CACHES });
  await deps.save(key, bytes);
  log(`\nkept ${Math.round(bytes.byteLength / MB)} MB of dependencies\n`);
  leaveStage(Phase.Ready);
}

const lockOf = (files: Bytes) => files[NPM_LOCKFILE] && new TextDecoder().decode(files[NPM_LOCKFILE]);

async function startFeega(room: string) {
  const ready = new Promise<string>((resolve) => vm.on('server-ready', (port: number, url: string) => port === EDITOR_PORT && resolve(url)));
  const proc = await run('node', [`${FEEGA_DIR}/cli.cjs`, APP_DIR, '--port', String(EDITOR_PORT), '--no-open'], APP_DIR, { ...FEEGA_ENV, FEEGA_CLOUD_REPO: opened.repo, FEEGA_CLOUD_REF: opened.ref || 'HEAD', FEEGA_CLOUD_ROOM: room, FEEGA_CLOUD_URL: location.origin });
  const exitedFirst = new Promise<never>((_, reject) => proc.exit.then((code) => reject(new Error(`Feega exited with code ${code} before the editor opened\n${tailOf($('log').textContent ?? '')}`))));
  editor.src = framedPreviewOf(await Promise.race([ready, exitedFirst]));

  return proc;
}

function watchDevServer(proc: Awaited<ReturnType<typeof run>>) {
  watchExit(proc, () => $('log').textContent ?? '', (exit) => {
    window.dispatchEvent(new CustomEvent(EXIT_EVENT, { detail: exit }));
    enter(Phase.Exited);
  });
}

const vms = vmSlot(bootCloudVm);
const feegaBundle = async () => (await editorBundle()).bundle;

async function prepared(input: string) {
  const { repo, ref } = repoOf(input);
  const { files, commit } = await repoAt(repo, ref);
  const installing = installable(files);
  const key = await depKeyOf(lockOf(installing), PATCHES_VERSION);
  const cached = key ? deps.lookup(key) : Promise.resolve(null);

  return { files: installing, commit, key, cached };
}

const repos = prefetcher(prepared);

function prefetch(input: string) {
  vms.warm();
  feegaBundle().catch(() => undefined);
  repos.warm(input);
}

async function open(input: string, { room = '' }: { room?: string } = {}) {
  const { repo, ref } = repoOf(input);
  enter(Phase.Fetching);
  const booted = vms.take();
  log(startedLine(Phase.Booting, Math.round(performance.now() - started)));
  const feega = feegaBundle();
  const ticket = roomTicket(repo, ref);
  const { files, commit, key, cached } = await repos.take(input);
  mark('repo fetched');
  const envNotice = envNoticeOf(files);
  if (envNotice) {
    log(`\nnote: ${envNotice}\n`);
  }
  opened = { repo, ref, commit };
  mounted = detached(onlyText(files));
  original = textByPath(mounted);

  enter(Phase.Booting);
  vm = await booted;
  vm.attachPreview(editor);

  const served = sveltekitInVm(nextInVm(files));
  if (served.prefix === PrefixKept.Yes || prefixOf(files) === PrefixKept.Yes) {
    keepAppPrefix();
  }
  await Promise.all([feega.then((bundle) => vm.mount(treeOf(bytesByPath(bundle)), { mountPoint: FEEGA_DIR })), mountFresh(vm, treeOf(served.files), APP_DIR)]);
  mark('files mounted');

  const hit = await cached;
  if (hit) {
    enter(Phase.Restoring);
    log('dependencies from the browser cache\n');
    await restoredOrFresh({
      restore: () => restoreDeps(hit),
      forget: () => deps.forget(key as string),
      install: installFresh,
      log: (line) => log(`${line}\n`)
    });
  } else {
    enter(Phase.Installing);
    await installFresh();
  }
  mark('dependencies ready');
  original[NPM_LOCKFILE] = await vm.fs.readFile(`${APP_DIR}/${NPM_LOCKFILE}`, 'utf-8');

  Object.entries(original).forEach(([path, content]) => (writes.took(path, content), syncedWrites.took(path, content)));
  const joined = await joinCloudRoom(await ticket, repo, ref);
  if (joined && room) {
    joined.link.opened.then(() => joined.link.send({ kind: 'sync' }));
  }
  enter(Phase.Starting);
  const feegaProc = await startFeega(joined?.id ?? '');
  enter(Phase.Ready);
  setTimeout(() => settled(trailMemory, repo), IDLE_READY_MS);
  projectSync?.stop();
  projectSync = cloudProjectSync({ repo, ref, edits: editedInVm });
  projectSync.start();
  if (key && !hit && keepsDeps(browserBudget())) {
    saveWhenIdle(() => keepDeps(key), browserHost()).catch((error) => log(`\nkeeping dependencies: ${error}\n`));
  }
  facts.ready = true;
  tellState();
  await firstStart({ exit: feegaProc.exit, logText: () => $('log').textContent ?? '', windowMs: FIRST_START_MS, pollMs: FIRST_START_POLL_MS, now: () => performance.now(), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) });
  await devServerUp({ exit: feegaProc.exit, logText: () => $('log').textContent ?? '', windowMs: DEV_SERVER_MS, pollMs: FIRST_START_POLL_MS, now: () => performance.now(), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) });
  markOpened(browserMemory());
  watchDevServer(feegaProc);
}

const tellEditor = () => cloud.room && editor.contentWindow?.postMessage({ kind: PEERS, peers: othersOf(cloud.room) }, location.origin);

const facts: { ready: boolean; refused?: string; pullRequest?: string } = { ready: false };

let webEmail = '';

function tellState() {
  editor.contentWindow?.postMessage({ kind: CLOUD_STATE, state: cloudStateOf({ account, ...facts }) }, location.origin);
  if (webEmail) {
    editor.contentWindow?.postMessage(accountMessageOf(webEmail), location.origin);
  }
}

cloud.setUser = (email) => {
  webEmail = email;
  tellState();
};

function showRoom(room: PeersMessage) {
  cloud.room = room;
  const computer = room.peers.find((p) => p.role === COMPUTER);
  $('computer').textContent = computer ? `connected: ${computer.name}` : 'waiting for your computer…';
  tellEditor();
}

const writes = writesLedger();
const syncedWrites = writesLedger();
let projectSync: ReturnType<typeof cloudProjectSync> | null = null;

async function takeWrite({ from, path, content }: WriteMessage) {
  writes.took(path, content);
  await vm.fs.writeFile(`${APP_DIR}/${path}`, content);
  log(`\n${from} wrote ${path}\n`);
}

async function editedInVm() {
  let edited = false;
  for (const [path, content] of Object.entries(await current())) {
    edited = (shared(path) && syncedWrites.isNew(path, content)) || edited;
  }

  return edited;
}

async function shareWrites(link: RoomLink) {
  const others = (cloud.room?.peers.length ?? 0) > 1;
  if (!others) {
    return;
  }

  const now = await current();
  for (const [path, content] of Object.entries(now)) {
    if (shared(path) && writes.isNew(path, content)) {
      link.send({ kind: 'write', path, content });
    }
  }
}

function linkBack(repo: string, ref: string) {
  const open = deepLinkOf(location.pathname, location.search) ? location.pathname + location.search : `${projectPathOf(repo)}?${new URLSearchParams({ ref })}`;
  return `${CLOUD_API.signIn}?${new URLSearchParams({ next: open })}`;
}

async function showRefused(response: Response) {
  const text = await response.text();
  if (response.status === HTTP_UNAVAILABLE) {
    return log(`\n${text}\n`);
  }

  facts.refused = text;
  tellState();
}

const roomTicket = (repo: string, ref: string) => fetch(`${CLOUD_API.room}?${new URLSearchParams({ repo, ref })}`);

async function joinCloudRoom(response: Response, repo: string, ref: string): Promise<Joined | null> {
  if (!response.ok) {
    await showRefused(response);
    return null;
  }

  const ticket = await response.json();
  const fromRoom: Record<string, (message: never) => unknown> = { [PEERS]: showRoom, write: takeWrite };
  const link = joinRoom(ticket, (message) => fromRoom[message.kind]?.(message as never));
  setInterval(() => shareWrites(link).catch((error) => log(`\nsharing edits: ${error}\n`)), SHARE_EVERY_MS);
  window.addEventListener('message', (event) => {
    if (event.source !== editor.contentWindow || event.data?.kind !== SELECTED) {
      return;
    }
    link.send({ kind: 'select', selection: selectionOf(event.data.at) });
  });

  return { link, id: ticket.id };
}

async function current() {
  const { files } = await vm.export(APP_DIR, { exclude: BUILD_OUTPUT });
  return textByPath(nextOutOfVm(sveltekitOutOfVm(onlyText(Object.fromEntries(files.map((f) => [f.path, f.contents])))), mounted));
}

async function download() {
  const patch = patchOf(original, await current());
  cloud.patch = patch;

  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([patch], { type: 'text/x-diff' }));
  link.download = 'feega.patch';
  link.click();
}

cloud.prefetch = prefetch;

function showFailure(error: unknown) {
  const cause = causeOf(error);
  window.dispatchEvent(new CustomEvent(FAILURE_EVENT, { detail: causeLine(cause) }));
  enter(Phase.Failed);
  log(`${causeLine(cause)}\n${cause.frames.join('\n')}\n`);
}

async function repair() {
  await vms.discard();
  forgetEditorBundle();
  await wipeStorage(browserStorage());
}

const warmth = temperatureOf(browserMemory());

function reportBoot(repo: string, { attempt, outcome, error }: Report) {
  const body = bootReportOf({ stage: $('phase').textContent ?? '', attempt, outcome, error, repo, engine: navigator.userAgent, assetVersion: ASSET_VERSION, temperature: warmth });
  postJson(CLOUD_API.bootFailure, body).catch(() => undefined);
}

addEventListener('pagehide', () => clearTrail(trailMemory));

function explainCrash(entry: Explained) {
  window.dispatchEvent(new CustomEvent(CRASH_EVENT, { detail: entry }));
  enter(Phase.Crashed);
}

const bootRepo = (input: string, link?: { room?: string }) =>
  bootWithRepair({
    attempt: () => open(input, link),
    repairing: () => {
      booting.attempt = 2;
      enter(Phase.Repairing);
    },
    wipe: repair,
    report: (report) => reportBoot(repoOf(input).repo, report),
    failed: showFailure
  });

cloud.open = (input, link) => {
  const { repo } = repoOf(input);
  const entry = entryFor(trailMemory, repo);
  if (entry !== Entry.Boot) {
    return Promise.resolve(explainCrash(entry));
  }

  Object.assign(booting, { repo, attempt: 1 });
  return bootRepo(input, link);
};

cloud.retry = (input, link) => {
  grantRetry(trailMemory, repoOf(input).repo);
  return cloud.open?.(input, link) ?? Promise.resolve();
};

async function openPull() {
  const now = await current();
  const files = changesOf(original, now);
  if (!Object.keys(files).length) {
    return log('\nnothing changed yet\n');
  }

  const response = await fetch(CLOUD_API.pull, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...opened, files, patch: patchOf(original, now) })
  });
  if (!response.ok) {
    return log(`\npull request failed: ${await refusal(response)}\n`);
  }

  const { url } = await response.json();
  facts.pullRequest = url;
  tellState();
  window.open(url, '_blank', 'noopener');
}

async function loadAccount() {
  account = await json(CLOUD_API.me);
  cloud.account = account;
  tellState();
}

async function signOut() {
  await fetch(CLOUD_API.signOut, { method: 'POST' });
  window.location.reload();
}

async function webSignOut() {
  await fetch(CLOUD_API.webSignOut, { method: 'POST' });
  window.location.assign(LOGIN_PATH);
}

const failed = (what: string) => (error: unknown) => log(`\n${what}: ${error}\n`);

const cloudHandlers: CloudHandlers = {
  [CloudAction.LocalAgent]: () => showConnect().catch(failed('connect')),
  [CloudAction.DownloadPatch]: () => download().catch(failed('patch')),
  [CloudAction.OpenPullRequest]: () => openPull().catch(failed('pull request')),
  [CloudAction.ViewPullRequest]: () => window.open(facts.pullRequest, '_blank', 'noopener'),
  [CloudAction.ConnectGithub]: () => window.location.assign(linkBack(opened.repo, opened.ref)),
  [CloudAction.DisconnectGithub]: () => signOut().catch(failed('sign out')),
  [CloudAction.Projects]: () => window.location.assign(DASHBOARD_PATH)
};

async function showConnect() {
  const response = await fetch(`${CLOUD_API.connect}?${new URLSearchParams({ repo: opened.repo, ref: opened.ref })}`);
  if (!response.ok) {
    return showRefused(response);
  }

  const { code } = await response.json();
  $('command').textContent = `FEEGA_CLOUD_URL=${location.origin} npx feega connect ${code}`;
  $<HTMLDialogElement>('connect').showModal();
}

const readable = (path: string, bytes: Uint8Array) => (TEXT_ASSET.test(path) ? new TextDecoder().decode(bytes) : bytes);

const assetBytes = (content: string | Uint8Array) => (typeof content === 'string' ? new TextEncoder().encode(content) : content);

const tellPreview = (answer: Answer) => editor.contentWindow?.postMessage({ kind: ClientPreviewKind.Answer, ...answer }, location.origin);

async function builtFiles() {
  const plan = buildPlanOf(await readJson(`${APP_DIR}/package.json`), original);
  if (plan.error !== undefined) {
    throw new Error(plan.error);
  }

  const [command, ...args] = plan.command;
  const code = await (await run(command, args, APP_DIR)).exit;
  if (code !== 0) {
    throw new Error(`the build exited with ${code}, see the log`);
  }

  const { files } = await vm.export(`${APP_DIR}/${plan.outDir}`);
  const upload = uploadOf(Object.fromEntries(files.map((f) => [f.path, readable(f.path, f.contents)])));
  return Object.fromEntries(Object.entries(upload).map(([path, content]) => [path, assetBytes(content)]));
}

async function answered<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error(await response.text());
  }

  return response.json();
}

const postJson = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function uploadFile(url: string, bytes: Uint8Array) {
  const response = await fetch(url, { method: 'PUT', headers: { 'content-type': OCTET_STREAM, 'x-upsert': 'true' }, body: bytes as BodyInit });
  if (!response.ok) {
    throw new Error(`upload failed: ${response.status}`);
  }
}

async function publishPreview({ days }: { days: number }) {
  const files = await builtFiles();
  const sizes = Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, bytes.byteLength]));
  const { id, uploads } = await answered<{ id: string; uploads: { path: string; url: string }[] }>(await postJson(CLOUD_API.previews, { repo: opened.repo, days, sizes }));
  await Promise.all(uploads.map(({ path, url }) => uploadFile(url, files[path])));

  tellPreview({ preview: await answered(await postJson(CLOUD_API.previewsFinish, { id })) });
}

async function revokePreview({ id }: { id: string }) {
  const response = await fetch(`${CLOUD_API.previews}?${new URLSearchParams({ id })}`, { method: 'DELETE' });
  tellPreview(response.ok ? {} : { error: await response.text() });
}

const previewAsks: Record<string, (data: never) => Promise<void>> = { [ClientPreviewKind.Ask]: publishPreview, [ClientPreviewKind.Revoke]: revokePreview };

window.addEventListener('message', (event) => {
  const ask = previewAsks[event.data?.kind];
  if (event.source !== editor.contentWindow || !ask) {
    return;
  }

  ask(event.data as never).catch((error) => tellPreview({ error: error.message }));
});

$('copy').addEventListener('click', () => navigator.clipboard.writeText($('command').textContent ?? ''));
editor.addEventListener('load', () => (tellEditor(), tellState()));
window.addEventListener('message', onCloudAction(() => editor.contentWindow, cloudHandlers));
window.addEventListener('message', onEditorSignOut(() => editor.contentWindow, () => webSignOut().catch(failed('sign out'))));
loadAccount().catch((error) => log(`\naccount: ${error}\n`));
const crashedBefore = takeStaleTrail(trailMemory);
if (crashedBefore) {
  postJson(CLOUD_API.bootFailure, crashReportOf(crashedBefore, navigator.userAgent, warmth)).catch(() => undefined);
}
vms.warm();
