import { execFile } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, join, relative, sep } from 'node:path';
import type { ViewMessage } from '../../inspect/src/messages';
import { feegaHome } from '../../inspect/src/host/feega-home';
import { appsAt, chosenApp, type AppChoice } from '../../inspect/src/host/app-root';
import { readyLine, upLine } from './ready-line';
import { folderFrom } from './folder-line';
import { hostHealth } from './host-health';
import { blockerAt, missingAt } from '../../inspect/src/host/diagnosis';
import { diskFolder, diskTree, projectRootAt } from '../../inspect/src/host/disk-tree';
import { AppPresence } from '../../inspect/src/app-presence';
import { isPlainFolder } from '../../inspect/src/host/plain-folder';
import { isCrowded } from '../../inspect/src/host/crowded';
import { friendlyReason } from '../../inspect/src/host/first-run';
import { adapterDirOf, nodePlatform } from '../../inspect/src/host/node-platform';
import type { Platform } from '../../inspect/src/host/platform';
import { terminalTip } from '../../inspect/src/host/skill-hint';
import { NoticeSurface, TERMINAL_NOTICE, noticeOnce } from '../../inspect/src/host/telemetry-notice';
import { killOrphans } from '../../inspect/src/host/orphans';
import { homeAi, HomeAiMode, waitTransport, type HomeAi } from '../../inspect/src/host/ai/home-ai';
import { homeApps } from '../../inspect/src/host/home/home-apps';
import { inspectSession, memoOf } from '../../inspect/src/host/session';
import { Run, Schedule, SignInMode, argsOf, opensBrowser, usageOf, type Args, type Browser } from './args';
import { LATEST_TIMEOUT_MS, RELAUNCHED_ENV, launchLatest } from './relaunch';
import { npmLatest } from '../../inspect/src/host/whats-new';
import { editorServer } from '../../inspect/src/host/editor-server';
import { claimHostEnv } from '../../inspect/src/host/child-env';
import { dropLeftApp } from '../../inspect/src/host/left-app';
import { editorWiring, HostMode, hostModeOf } from './vm';
import { shareApiOf, swappableShare } from './sandbox-share';
import { rejoinSwap } from './rejoin-swap';
import { rejoinWiring } from './rejoin-wiring';
import { WAIT_ASSIGN_ENV, waitForAssign } from './wait-assign';
import { keysSend } from './keys-send-cli';
import { sandboxLeased } from './lease';
import { sandboxWork } from './cloud-work';
import { rememberApp, sandboxChooser, arrivedApp } from './sandbox-apps';
import { ProjectChoice, Stored } from '../../inspect/src/host/platform';
import { appChoicesIn } from '../../packages/dev-run/src/run-plan';
import { markingPrint } from './open-marks';
import { sandboxOpen } from './sandbox-open';
import { FILES_MARK_ENV, FILES_NEVER_ARRIVED, WaitEnd, waitFiles, withStage } from './files-wait';
import { OPENS_NO_FILES, SHARE_LIVE } from '../../packages/share-protocol/src/live';
import { serveMcp } from './mcp/run';
import { connect } from './connect/run';
import { printReviewLink } from './review-link';
import { runPrComment } from './pr-comment';
import { ghRun } from './gh';
import { fetchStatuses, loadPlaywright, openProbe } from './check/browser';
import { runCheck } from './check/command';
import { openGrader } from './score/browser';
import { runScore } from './score/command';
import { runWake, runWakeSettings } from './wake-cli';
import { Os, disclosureOf, install as installJob, jobOf, uninstall as uninstallJob, type Exec } from '../../inspect/src/host/wake/scheduler';
import { settingsStore, wakeOnce } from '../../inspect/src/host/wake/wake-host';
import { printDeviceId } from './device-id-cli';
import { cloudUrlOf, execGit } from '../../inspect/src/host/review-link';
import { editorFor, editorRegistry } from '../../inspect/src/host/local-bridge/editors';
import { fileAccountStore } from '../../inspect/src/host/account';
import { machinePerson } from '../../inspect/src/host/machine-credential';
import { shareHost } from '../../inspect/src/host/share/share-host';
import { cloudShare } from '../../inspect/src/host/share/share-port-factory';
import { Place } from '../../inspect/src/host/share/standing';
import { policyOf } from '../../inspect/src/host/share/p2p/candidates';
import { loadRuntime } from '../../inspect/src/host/share/p2p/datachannel-runtime';
import { accountStoreOf, callerTokenOf, cloudApiOf, homeAccountOf, relayUrlOf } from './cloud';
import { deviceDimsOf, nodeMachine } from '../../inspect/src/host/device-dims';
import { nodeDeviceId } from '../../inspect/src/host/device-id';
import { Device, terminalEditor, UsageKind, type UsageDims, fileInstallStore, installOf, nodeUsageEnabled, usageSession } from '../../inspect/src/host/usage';
import { Asker, askingLine, deniedLine, FolderAccess, folderAccess } from '../../inspect/src/host/folder-access';
import { StartCause, factsOf, stopSpawned } from '../../inspect/src/host/dev-server';
import { LAYOUT_ENV, SettingKey, settingsWith } from '../../inspect/src/settings';
import { pluginsRoot } from '../../packages/plugin-store/src/registry';
import { runPlugin, terminalIo } from './plugin-cli';
import { MIN_NODE_MAJOR, nodeSupported } from './node-version';
import { commandOf, fileInstallStore as fileCommandStore, offerGlobal, onPath } from './global-command';
import { askLine, installGlobal, interactive, openUrl, runChild } from './terminal';
import { runSignIn } from './sign-in-cli';
import { hostApi } from './host/api';
import { HostAction, proofHeader } from '../../packages/share-protocol/src/host-proof';
import { HostAuth, phoneHost, rejoinedHost, runHostCommand, retiredHost } from './host/command';
import { autoLink, keepStepping, closeLink } from './host/auto-link';
import { linkLease } from './host/link-lease';
import { phonePort } from './host/phone-port';
import { pageAsked, siteWanted } from './site-later';
import { homeEngine, shownAfter, type Engine } from './home-engine';
import { freeOwner } from './host/free-owner';
import { SITE_ENV, Site } from '../../inspect/src/host/peer/site';
import { freeFolder, makeFreeFolder } from '../../inspect/src/host/ai/free-folder';
import type { PhonePort } from '../../inspect/src/host/phone-port';
import { keyStore, operatorApi, operatorKeyOf, runRelayCommand } from './host/operator';
import { relayHostUrl } from '../../packages/share-protocol/src/operator';
import { hostFiles } from './host/files';
import { keepLinked, LinkEnd } from './host/link';
import { relayConnector } from './host/relay-link';
import { desktopGroupLink } from '../../inspect/src/host/chats/group-link';
import { groupCalls } from '../../inspect/src/host/peer/group-calls';
import { awayGroup } from '../../inspect/src/host/peer/away-group';
import { farChats } from '../../inspect/src/host/peer/far-chats';
import type { Elsewhere } from '../../inspect/src/host/phone/elsewhere';
import { computerChats, computerProjects, hostChats } from './host/phone-chats';
import { deskLink } from '../../inspect/src/host/peer/desk';
import { inboxAskLine, peersLine, railLine } from '../../inspect/src/host/peer/desk-lines';
import type { InboxAskMessage } from '../../inspect/src/host/peer/inbox-share';
import { PhoneGate } from '../../inspect/src/host/share/phone-gate';
import { fileStorage, openBook, phoneBookPath } from '../../inspect/src/host/phone/device-book';
import { linkPorts, Pairing } from '../../inspect/src/host/phone/pairing';
import { Challenges } from '../../inspect/src/host/phone/proof';
import { PHONE_QR_SWITCH, phoneQrOn } from '../../packages/share-protocol/src/phone-link';
import { terminalCode } from './host/terminal-code';
import type { Present } from '../../packages/share-protocol/src/frame';
import { peerCounter, presenceTo } from './host/presence';
import { whenParentGone } from './parent-gone';
import { attachLimitsOf } from '../../inspect/src/host/share/attach-limits';
import { routineFeedApi, runRoutineFeed } from './host/routine-feed';
import { hostNotifier } from './host/host-notifier';
import { hostPusher } from './host/host-pusher';
import { installService, uninstallService } from './host/service';
import { CLOUD_BASE } from '../../inspect/src/host/cloud-api';
import { hostname } from 'node:os';
import { resolveNoApp, type Opened } from './no-app';
import { Terminal, askApp as askAppIn, askScript as askScriptIn } from './prompts';
import { NO_PROJECT_TIP, NoProject, dashboardLine, homeLine, isHome, noProjectRoute } from './no-project-route';
import { Entry, Outcome as Entered, Route, detectedOf, entryOutcome, routeOf } from './project-choice';
import { pickLine } from './menu';
import { homeLanding, type EditResult } from '../../inspect/src/host/home/landing';
import { desktopSettingsText } from '../../inspect/src/host/home/recents';
import { keptMid, working } from '../../inspect/src/host/peer/kept';
import { dirKey } from '../../inspect/src/host/chats/all-chats';
import { homeRowSource } from '../../inspect/src/host/home/rows-source';
import { nodeScanFs } from '../../inspect/src/host/home/scan';
import { SCAN } from '../../inspect/src/host/home/scan-table';
import { catalogAt, nodePorts } from '../../cli/lib/scaffold/node-ports';
import { scaffoldProject } from '../../cli/lib/scaffold/scaffold';
import type { NewProjectAsk } from '../../packages/home-ui/src/host';
import { hostOfEnv } from '../../inspect/src/sources';

declare const FEEGA_VERSION: string;

async function usageOnce(kind: UsageKind, dims: UsageDims) {
  const usage = usageSession({
    identity: () => ({ ...installOf(fileInstallStore()), version: FEEGA_VERSION, editor: terminalEditor(process.env), ...hostOfEnv(process.env), os: process.platform, arch: process.arch, device: Device.Cli, deviceId: nodeDeviceId() }),
    device: () => deviceDimsOf(nodeMachine(), null),
    enabled: () => nodeUsageEnabled(process.env, settingsWith(() => undefined), FEEGA_VERSION)
  });
  usage.begin();
  usage.track(kind, dims);
  await usage.end();
}

const noProject = () => usageOnce(UsageKind.NoProject, { error_class: StartCause.NoPackage });

const readManifest = (dir: string) => readFile(join(dir, 'package.json'), 'utf8').catch(() => null);

async function noRoot(dir: string, browser: Browser): Promise<string | NoProject.Home | null> {
  await noProject();
  const reason = await missingAt(diskFolder(dir));
  if (noProjectRoute({ browser, ci: Boolean(process.env.CI), interactive: interactive() }) === NoProject.Home) {
    say(`feega: ${reason}`);
    return NoProject.Home;
  }
  if (!interactive()) {
    say(`feega: ${reason}`);
    return null;
  }

  return resolveNoApp({ ask: askLine, say, ports: nodePorts(), catalog: () => catalogAt(__dirname), open: openable }, dir, reason);
}

const relativeLabel = (root: string, dir: string) => `./${relative(dir, root).split(sep).join('/')}`;

enum Outcome {
  Root = 'root',
  Blocked = 'blocked',
  Nothing = 'nothing'
}

type Look = { outcome: Outcome.Root; root: string } | { outcome: Outcome.Blocked; reason: string } | { outcome: Outcome.Nothing };

async function look(dir: string): Promise<Look> {
  if (!existsSync(dir)) {
    return { outcome: Outcome.Blocked, reason: `${dir} does not exist` };
  }

  if (isCrowded(dir) && !(await chosenApp(dir, dir, diskTree))) {
    return { outcome: Outcome.Nothing };
  }

  const found = await projectRootAt(dir);

  const blocked = await blockerAt(diskFolder(found));

  return blocked ? { outcome: Outcome.Blocked, reason: blocked } : { outcome: Outcome.Root, root: found };
}

const execJob: Exec = (command, args) => new Promise((resolve, reject) => execFile(command, args, (error) => (error ? reject(error) : resolve())));

async function scheduled(mode: Schedule.Install | Schedule.Uninstall, root: string): Promise<void> {
  const deps = { os: process.platform as Os, home: homedir(), uid: process.getuid?.() ?? 0, exec: execJob };
  const job = jobOf({ dir: root, env: process.env });

  await (mode === Schedule.Install ? installJob(deps, job) : uninstallJob(deps, job));
}

async function rootOf(dir: string): Promise<string | null> {
  const seen = await look(dir);

  return seen.outcome === Outcome.Root ? seen.root : null;
}

async function openable(dir: string): Promise<Opened> {
  const seen = await look(dir);
  if (seen.outcome === Outcome.Root) {
    return { root: seen.root };
  }
  if (seen.outcome === Outcome.Blocked) {
    return { reason: seen.reason };
  }

  return { reason: await missingAt(diskFolder(dir)) };
}


type EditorArgs = Extract<Args, { run: Run.Editor }>;

async function mayRead(dir: string): Promise<boolean> {
  const who = process.env[STOP_ON_STDIN_END] ? Asker.Feega : Asker.Terminal;
  const access = await folderAccess(dir, () => say(`feega: ${askingLine(who)}`));
  if (access === FolderAccess.Denied) {
    say(deniedLine(who));
  }

  return access === FolderAccess.Open;
}

async function appRoot({ dir, browser, entry }: EditorArgs): Promise<string | NoProject.Home | NoProject.Dashboard | null> {
  const route = routeOf({ entry: entry ?? Entry.Ask, interactive: interactive() });
  if (route === Route.Dashboard) {
    return NoProject.Dashboard;
  }
  if (route === Route.Ask) {
    const detected = existsSync(dir) ? await detectedOf(dir, await appsAt(dir, dir, diskTree), readManifest) : [];
    const entered = await entryOutcome({ entry: entry ?? Entry.Ask, interactive: true, detected, pick: pickLine });
    if (entered.outcome === Entered.Dashboard) {
      return NoProject.Dashboard;
    }
    if (entered.outcome === Entered.Project) {
      return entered.app;
    }
  }

  const seen = await look(dir);
  if (seen.outcome === Outcome.Blocked) {
    say(`feega: ${seen.reason}`);
  }
  if (seen.outcome === Outcome.Nothing) {
    return noRoot(dir, browser);
  }
  if (seen.outcome !== Outcome.Root) {
    return null;
  }

  if (seen.root !== dir) {
    say(`feega: Using ${relativeLabel(seen.root, dir)}`);
  }

  return seen.root;
}

const KEEP_RUNNING = -1;
const NO_APP_LINE = 'feega: no app here yet. boards and chat are ready, and an app shows when it answers';
const STOP_ON_STDIN_END = 'FEEGA_STOP_ON_STDIN_END';
const STARTED_BY_NPM = 'npm_command';
const STOP_WITHIN_MS = 10_000;

const say = markingPrint({ print: (line: string) => console.log(line), file: process.env.FEEGA_MARKS_FILE });

const prompts = () => ({ terminal: process.stdin.isTTY ? Terminal.Tty : Terminal.None, say, ask: askLine });

const settingsText = async () => desktopSettingsText(process.platform, process.env, homedir());

const homeRows = homeRowSource({ home: homedir(), settingsText, fs: nodeScanFs, now: Date.now, rules: SCAN, scanned: (bucket) => void usageOnce(UsageKind.HomeScan, { found_bucket: bucket }) });

const scaffoldHere = async (ask: NewProjectAsk) => scaffoldProject({ ...ask, catalog: await catalogAt(__dirname) }, nodePorts(), () => undefined);

const askApp = (apps: AppChoice[]) => askAppIn(prompts(), apps);

const askScript = (scripts: string[], app: string) => askScriptIn(prompts(), scripts, app);

async function sessionAt(cwd: string): Promise<Record<string, unknown> | null> {
  const editor = editorFor(editorRegistry().list(), { cwd });
  if (!editor) {
    return null;
  }

  const reply = await fetch(`http://127.0.0.1:${editor.port}/session`, { headers: { authorization: `Bearer ${editor.token}` } }).catch(() => null);
  return reply?.ok ? ((await reply.json()) as Record<string, unknown>) : null;
}

const HEARTBEAT_MS = 30_000;

const healthNow = () => hostHealth({ env: process.env, print: say, complain: (line) => console.error(line), events: process });

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function hostEditor(root: string, notifyUser: Platform['notifyUser'], notifyPhone: Platform['notifyPhone'], away: Elsewhere, groupAway?: Platform['groupAway']) {
  const hostMode = hostModeOf(process.env);
  const hostEnv = claimHostEnv(process.env);
  const wiring = editorWiring(hostMode);
  const editor = await editorServer(join(__dirname, 'webview'), 0, wiring.origin, null, undefined, healthNow(), Place.Computer, away);
  const transport = wiring.transport(editor.transport);
  const account = accountStoreOf(hostEnv);
  const far = farChats(transport, { base: hostEnv.FEEGA_WEB_URL ?? CLOUD_BASE, token: () => callerTokenOf(hostEnv, account), name: hostname(), keys: join(feegaHome(), 'computer-links.json') });
  const accountApi = cloudApiOf(hostEnv, account);
  const ports = cloudShare({ api: shareApiOf(null, accountApi), relayUrl: relayUrlOf(hostEnv), webUrl: hostEnv.FEEGA_WEB_URL, send: fetch, editorUrl: async () => editor.url });
  const host = wiring.platform(nodePlatform({ root, launcher: join(__dirname, 'launcher'), version: FEEGA_VERSION, transport: far.transport, print: say, account, share: ports.share, cloud: ports.cloud, projects: accountApi, carry: accountApi.carry, teams: accountApi, plugins: { root: pluginsRoot(), dev: () => [] }, ...(groupAway && { groupAway }) }));
  const platform = { ...host, notifyUser, notifyPhone, chooseApp: async (apps: string[]) => apps[0] ?? null, chooseScript: async (scripts: string[]) => scripts[0] ?? null, projectChoice: ProjectChoice.Switcher };
  await killOrphans(memoOf(platform));
  const editing = inspectSession(platform, root, null);
  const started = await editing.start();
  const appUrl = 'refused' in started ? undefined : started.url;
  if (!appUrl) {
    say(`feega host: the dev server did not start (${friendlyReason(started)}). The editor still opens.`);
  }

  return { editorUrl: editor.url, appUrl, routines: editing.routines, post: (message: ViewMessage) => void transport.send(message), close: async () => (far.stop(), await editing.stop(), await editor.close()) };
}

const desk = deskLink((line) => say(line));
const deskInbox = { now: desk.inbox, changed: desk.onInbox, take: (ask: InboxAskMessage) => say(inboxAskLine(ask)) };
const deskSidebar = { now: () => desk.sidebar(), changed: (listener: () => void) => desk.onSidebar(listener) };

const localGroupCalls = (env: NodeJS.ProcessEnv = process.env) => {
  const link = desktopGroupLink(undefined, env);

  return link ? groupCalls(link) : undefined;
};

type EditorPhone = { port: PhonePort; connect: () => void; close: () => void };

const AUTO_LINK_EVERY_MS = 5_000;

let stopAutoLink: () => void = () => undefined;

function editorPhone(root: string, editor: { editorUrl: string; appUrl: () => string | undefined; post: (message: ViewMessage) => void; connects: () => boolean; env: NodeJS.ProcessEnv; onPresence?: (visitors: Present[]) => void }): EditorPhone | undefined {
  if (!phoneQrOn(process.env[PHONE_QR_SWITCH])) {
    return undefined;
  }

  const web = editor.env.FEEGA_WEB_URL ?? CLOUD_BASE;
  const files = hostFiles(feegaHome());
  const store = fileAccountStore();
  const api = hostApi(web, fetch);
  const lease = linkLease(feegaHome());
  const options = { roots: [root] };
  const deps = { mode: HostAuth.Account, options, files, api, web, relay: relayUrlOf(editor.env), hostname: hostname(), version: FEEGA_VERSION, platform: process.platform, bearer: () => callerTokenOf(editor.env, store), signIn: async () => 1, say };

  const account = async () => (await store.read())?.user.id ?? null;
  const tellPresence = presenceTo(editor.post);
  const port = phonePort({
    account,
    register: () => phoneHost(deps),
    rejoin: () => rejoinedHost({ ...deps, say: () => undefined }),
    kept: () => files.read(),
    retire: (hostId) => retiredHost(deps, hostId),
    lease,
    now: Date.now,
    keys: () => files.key(),
    gate: async (hostId) => new PhoneGate({ hostId, book: await openBook(fileStorage(phoneBookPath())), pairing: new Pairing(linkPorts), challenges: new Challenges(), byAccount: editor.connects }),
    access: async (id, remote) => (await callerTokenOf(editor.env, store).then((bearer) => (bearer ? api.access(bearer, id, { remote }) : false))),
    link: ({ config, privateKey, publicKey, phones, signal, door, beat }) =>
      keepLinked({
        beat,
        id: config.id,
        privateKey,
        version: FEEGA_VERSION,
        platform: process.platform,
        heartbeatMs: HEARTBEAT_MS,
        signal,
        api,
        say,
        now: Date.now,
        sleep: pause,
        projects: () => computerProjects(root === freeFolder(homedir()) ? '' : root),
        connect: relayConnector({ relay: config.relay, web: config.web, editorUrl: editor.editorUrl, appNow: () => editor.appUrl() ?? null, root, seal: { identity: { publicKey, privateKey }, hostId: config.id, ...(config.allowUnsealed && { allowPlain: true as const }) }, owner: async (ask) => api.owner(config.id, await proofHeader(privateKey, config.id, HostAction.Owner, Date.now()), ask), phones, door, elsewhere: computerChats(root, undefined, desk, deskSidebar), reach: desk, groupCalls: localGroupCalls(editor.env), rail: (synced) => say(railLine(synced).trimEnd()), inbox: deskInbox, attach: { limits: attachLimitsOf(process.env) }, presence: (visitors) => { tellPresence(visitors); editor.onPresence?.(visitors); } })
      })
  });
  const step = autoLink({ port, lease, account, enabled: editor.connects, now: Date.now });

  return {
    port,
    connect: () => {
      stopAutoLink();
      stopAutoLink = keepStepping(step, (changed) => store.subscribe?.(changed) ?? (() => undefined), AUTO_LINK_EVERY_MS);
    },
    close: () => closeLink(stopAutoLink, port, lease)
  };
}

async function hostMain(args: Extract<Args, { run: Run.Host }>): Promise<number> {
  const web = args.web ?? process.env.FEEGA_WEB_URL ?? CLOUD_BASE;
  const store = fileAccountStore();
  const abort = new AbortController();
  process.once('SIGINT', () => abort.abort());
  process.once('SIGTERM', () => abort.abort());
  const files = hostFiles(feegaHome());
  const key = await operatorKeyOf(process.env, keyStore(feegaHome()));
  const operated = key !== null && (args.relay !== undefined || (await files.read())?.selfHosted === true);
  const apiOf = (address: string, base: string) => (operated && key ? operatorApi({ key, relay: relayHostUrl(address) }) : hostApi(base, fetch));

  return runHostCommand({
    command: args.command,
    mode: operated ? HostAuth.Operator : HostAuth.Account,
    options: { roots: args.roots, name: args.name, relay: args.relay, web: args.web, allowUnsealed: args.allowUnsealed },
    files,
    api: apiOf(args.relay ?? relayUrlOf(process.env), web),
    web,
    relay: relayUrlOf(process.env),
    hostname: hostname(),
    version: FEEGA_VERSION,
    platform: process.platform,
    bearer: () => callerTokenOf(process.env, store),
    signIn: () => runSignIn({ say, openBrowser: openUrl, store, signal: abort.signal, mode: SignInMode.Device, appUrl: web }),
    say,
    phoneQr: phoneQrOn(process.env[PHONE_QR_SWITCH]),
    phones: async (hostId) => new PhoneGate({ hostId, book: await openBook(fileStorage(phoneBookPath())), pairing: new Pairing(linkPorts), challenges: new Challenges() }),
    showCode: (link) => say(terminalCode(link)),
    sleep: pause,
    service: { install: (job) => installService({ os: process.platform as Os, home: homedir(), uid: process.getuid?.() ?? 0, exec: execJob }, job), uninstall: (job) => uninstallService({ os: process.platform as Os, home: homedir(), uid: process.getuid?.() ?? 0, exec: execJob }, job) },
    link: async ({ config, privateKey, publicKey, phones }) => {
      const lease = linkLease(feegaHome());
      lease.claim();
      const root = await rootOf(config.roots[0] ?? process.cwd());
      if (!root) {
        say(`feega host: no web app found in ${config.roots[0] ?? process.cwd()}. Pass --root <dir>.`);

        return LinkEnd.Refused;
      }

      const away = await hostChats(config.roots, root, rootOf);
      const env = { ...process.env };
      const groupAway = awayGroup({ base: config.web, token: () => callerTokenOf(env, store), ownId: config.id, name: hostname(), keys: join(feegaHome(), 'computer-links.json') });
      const editor = await hostEditor(root, hostNotifier({ id: config.id, privateKey, web: config.web, send: fetch, now: Date.now }), hostPusher({ id: config.id, privateKey, web: config.web, send: fetch, now: Date.now }), away, groupAway);
      say(`feega host: serving ${root}`);
      const feeding = new AbortController();
      abort.signal.addEventListener('abort', () => feeding.abort());
      if (!operated) {
        void runRoutineFeed({ id: config.id, privateKey, root, api: routineFeedApi(config.web, fetch), fire: editor.routines.event, now: Date.now }, feeding.signal, pause);
      }
      const end = await keepLinked({
        id: config.id,
        privateKey,
        version: FEEGA_VERSION,
        platform: process.platform,
        heartbeatMs: HEARTBEAT_MS,
        signal: abort.signal,
        api: apiOf(config.relay, config.web),
        say,
        now: Date.now,
        sleep: pause,
        beat: lease.claim,
        projects: () => computerProjects(root, config.roots),
        connect: relayConnector({ relay: config.relay, web: config.web, editorUrl: editor.editorUrl, appUrl: editor.appUrl, root, seal: { identity: { publicKey, privateKey }, hostId: config.id, ...(config.allowUnsealed && { allowPlain: true as const }) }, owner: async (ask) => apiOf(config.relay, config.web).owner(config.id, await proofHeader(privateKey, config.id, HostAction.Owner, Date.now()), ask), phones, elsewhere: away, reach: desk, groupCalls: localGroupCalls(env), rail: (synced) => say(railLine(synced).trimEnd()), inbox: deskInbox, attach: { limits: attachLimitsOf(process.env) }, presence: presenceTo(editor.post) })
      });
      feeding.abort();
      groupAway.close();
      await editor.close();

      return end;
    }
  });
}

const relaunchReadyFile = join(tmpdir(), `feega-relaunch-${process.pid}`);

const updated = (): Promise<number | null> =>
  launchLatest({
    context: { current: FEEGA_VERSION, env: process.env, argv: process.argv.slice(2), script: __filename },
    fetchLatest: npmLatest(fetch, LATEST_TIMEOUT_MS),
    spawn: runChild,
    readyFile: relaunchReadyFile,
    isReady: () => existsSync(relaunchReadyFile),
    say: (line) => console.error(line)
  });

async function main(): Promise<number> {
  if (!nodeSupported(process.versions.node)) {
    say(`feega: Node ${MIN_NODE_MAJOR}+ is required (found ${process.versions.node})`);
    return 1;
  }
  if (process.env[RELAUNCHED_ENV]) {
    writeFileSync(process.env[RELAUNCHED_ENV], '');
  }
  const hosted = Boolean(process.env[STOP_ON_STDIN_END]);
  if (!hosted) {
    const relaunched = await updated();
    rmSync(relaunchReadyFile, { force: true });
    if (relaunched !== null) {
      return relaunched;
    }
  }
  const args = argsOf(process.argv.slice(2), process.cwd());
  const commandStore = fileCommandStore();
  const command = () => commandOf(commandStore.read(), onPath(process.env.PATH));
  const offerCommand = () => (hosted ? Promise.resolve() : offerGlobal({ interactive: interactive(), store: commandStore, ask: askLine, install: installGlobal, say }));
  if (args.run === Run.Help) {
    say(usageOf(command()));
    return 0;
  }
  if (args.run === Run.Version) {
    say(FEEGA_VERSION);
    return 0;
  }
  if (args.run === Run.DeviceId) {
    return printDeviceId({ deviceId: nodeDeviceId, say });
  }
  void dropLeftApp(feegaHome());
  if (args.run === Run.Mcp) {
    await serveMcp({ cli: __filename, version: FEEGA_VERSION, cwd: process.cwd(), env: process.env, share: shareHost({ api: cloudApiOf(process.env, accountStoreOf(process.env)), relayUrl: relayUrlOf(process.env), send: fetch }) });
    return KEEP_RUNNING;
  }
  if (args.run === Run.Connect) {
    return (await connect(args.code, args.dir, process.env, say)) ? KEEP_RUNNING : 1;
  }
  if (args.run === Run.ReviewLink) {
    return printReviewLink({ mode: args.mode, cwd: args.dir, base: cloudUrlOf(process.env), git: execGit, session: () => sessionAt(args.dir), say });
  }
  if (args.run === Run.KeysSend) {
    return keysSend({ code: args.code, include: args.include }, { cloud: cloudApiOf(process.env, accountStoreOf(process.env)), dir: args.dir, say });
  }
  if (args.run === Run.PrComment) {
    return runPrComment({ file: args.file, flags: args, env: process.env, gh: ghRun, say });
  }
  if (args.run === Run.Check) {
    return runCheck({ url: args.url, routes: args.routes, out: args.out, say, open: async () => openProbe(await loadPlaywright(process.cwd()), __dirname), statuses: fetchStatuses(args.url) });
  }
  if (args.run === Run.Score) {
    return runScore({ url: args.url, output: args.output, out: args.out, say, open: () => openGrader((line) => say(`feega: ${line}`), __dirname) });
  }
  if (args.run === Run.Wake) {
    return runWake({ dir: args.dir, schedule: args.schedule, find: rootOf, register: scheduled, disclosure: disclosureOf(process.platform as Os), wake: (root) => wakeOnce({ root, launcher: join(__dirname, 'launcher'), env: process.env }), say });
  }
  if (args.run === Run.WakeSettings) {
    return runWakeSettings({ dir: args.dir, edit: args.edit, find: rootOf, store: settingsStore, now: Date.now, say });
  }
  if (args.run === Run.Plugin) {
    return runPlugin(terminalIo(pluginsRoot(), say), args.action, args.value);
  }
  if (args.run === Run.Error) {
    say(`feega: ${args.reason}\n\n${usageOf(command())}`);
    return 1;
  }
  if (args.run === Run.Host) {
    return hostMain(args);
  }
  if (args.run === Run.Relay) {
    const files = hostFiles(feegaHome());
    const localHostKey = async (sid: string) => ((await files.read())?.id === sid ? (await files.key()).publicKey : null);

    return runRelayCommand({ args, env: process.env, store: keyStore(feegaHome()), say, localHostKey });
  }
  if (args.run === Run.SignIn) {
    await offerCommand();
    const abort = new AbortController();
    process.once('SIGINT', () => abort.abort());
    return runSignIn({ say, openBrowser: openUrl, store: fileAccountStore(), signal: abort.signal, mode: args.mode, appUrl: process.env.FEEGA_APP_URL });
  }
  await offerCommand();
  args.layout && (process.env[LAYOUT_ENV] = args.layout);

  if (process.env[WAIT_ASSIGN_ENV] === '1') {
    await waitForAssign({ env: process.env, port: args.port });
    delete process.env[WAIT_ASSIGN_ENV];
  }

  const hostMode = hostModeOf(process.env);
  const filesMark = hostMode.mode === HostMode.Sandbox ? process.env[FILES_MARK_ENV] : undefined;
  const waitsForFiles = Boolean(filesMark && !existsSync(filesMark));
  const given = args.url || args.waits || waitsForFiles;
  if (!given && !(await mayRead(args.dir))) {
    return 1;
  }

  const found = given ? args.dir : await appRoot(args);
  if (!found) {
    return 1;
  }

  const hostEnv = claimHostEnv(process.env);
  const wiring = editorWiring(hostMode);
  const landing = isHome(found) ? homeLanding({ cwd: args.dir, home: homedir(), documents: join(homedir(), 'Documents'), rows: homeRows, edit: editFolder, scaffold: scaffoldHere }) : null;
  const attachedShare = swappableShare(hostMode.mode === HostMode.Sandbox ? hostMode.share : null);
  let reshare: () => Promise<{ live: true } | { live: false; reason: string }> = async () => ({ live: false, reason: 'the host is not ready' });
  const rejoin = rejoinWiring(process.env, rejoinSwap({ attach: (share) => attachedShare.swap(share), reshare: () => reshare() }));
  const peerCount = peerCounter((count) => say(peersLine(count)));
  const editor = await editorServer(join(__dirname, 'webview'), args.port, wiring.origin, landing, undefined, healthNow(), hostMode.mode === HostMode.Sandbox ? Place.CloudMachine : Place.Computer, computerChats(found, undefined, desk, deskSidebar), { secret: desk.secret, peers: peerCount.direct, kept: (chat, mid) => keptMid(found, chat, mid) }, rejoin);
  const account = accountStoreOf(hostEnv);
  const accountApi = cloudApiOf(hostEnv, account);
  const wired = wiring.transport(editor.transport);
  const transport = hostMode.mode === HostMode.Sandbox ? sandboxLeased(sandboxWork(wired, accountApi), accountApi) : wired;
  let activeTransport = transport;
  const machineOwner = hostMode.mode === HostMode.Sandbox ? machinePerson(hostEnv) : undefined;
  const ports = cloudShare({ api: attachedShare.api(accountApi), relayUrl: relayUrlOf(hostEnv), webUrl: hostEnv.FEEGA_WEB_URL, send: fetch, editorUrl: async () => editor.url, peers: () => loadRuntime(policyOf(hostEnv), hostEnv), place: hostMode.mode === HostMode.Sandbox ? Place.CloudMachine : Place.Computer, machineOwner, onPresence: peerCount.share });
  const groupAway = awayGroup({ base: hostEnv.FEEGA_WEB_URL ?? CLOUD_BASE, token: () => callerTokenOf(hostEnv, account), ownId: async () => (await hostFiles(feegaHome()).read())?.id ?? null, name: hostname(), keys: join(feegaHome(), 'computer-links.json') });
  const wanted = siteWanted(process.env);
  delete process.env[SITE_ENV];
  let session: ReturnType<typeof inspectSession> | null = null;
  let waitingAi: HomeAi | null = null;
  let far: ReturnType<typeof farChats> | null = null;

  let homeGone = Promise.resolve();

  async function freeChats(root: string): Promise<Engine> {
    const own = await editorServer(join(__dirname, 'webview'), 0, wiring.origin, null, undefined, healthNow(), Place.Computer, computerChats(root, undefined, desk, deskSidebar));
    const chats = wiring.transport(own.transport);
    const host = wiring.platform(nodePlatform({ root, launcher: join(__dirname, 'launcher'), version: FEEGA_VERSION, transport: chats, print: say, account, share: ports.share, cloud: ports.cloud, projects: accountApi, carry: accountApi.carry, teams: accountApi, plugins: { root: pluginsRoot(), dev: () => [] } }));
    const phone = editorPhone(root, { editorUrl: own.url, appUrl: () => undefined, post: (message: ViewMessage) => void chats.send(message), connects: () => host.settings()[SettingKey.ConnectDevices] !== false, env: hostEnv });
    if (!phone) {
      return { close: own.close };
    }

    const editing = inspectSession({ ...host, chooseApp: async () => null, chooseScript: async () => null, projectChoice: ProjectChoice.Switcher, phone: phone.port }, root, null);
    phone.connect();

    return {
      close: async () => {
        phone.close();
        await editing.stop();
        await own.close();
      }
    };
  }

  function chatsFromHome(root: string): () => Promise<void> {
    const lease = linkLease(feegaHome());
    const free = freeOwner(feegaHome());
    const mayServe = async () => {
      if (!phoneQrOn(process.env[PHONE_QR_SWITCH]) || !(await fileAccountStore().read()) || free.wanted() || !free.tryClaim()) {
        return false;
      }
      const linking = lease.tryClaim();
      linking || free.release();

      return linking;
    };

    return homeEngine({ mayServe, start: () => freeChats(root), busy: () => working(root, hostEnv), wanted: free.wanted, keep: free.renew, release: free.release, sleep: pause }).retire;
  }

  async function edit(root: string): Promise<boolean> {
    if (dirKey(root) === dirKey(freeFolder(homedir()))) {
      await freeOwner(feegaHome()).take(pause);
    }
    const later = wanted === Site.Later ? pageAsked(activeTransport) : null;
    far?.stop();
    far = farChats(later?.transport ?? activeTransport, { base: hostEnv.FEEGA_WEB_URL ?? CLOUD_BASE, token: () => callerTokenOf(hostEnv, account), name: hostname(), keys: join(feegaHome(), 'computer-links.json') });
    const host = wiring.platform(nodePlatform({ root, launcher: join(__dirname, 'launcher'), version: FEEGA_VERSION, transport: far.transport, print: say, account, share: ports.share, cloud: ports.cloud, projects: accountApi, carry: accountApi.carry, teams: accountApi, plugins: { root: pluginsRoot(), dev: () => args.devPlugins ?? [] }, keeper: machineOwner, groupAway }));
    let appUrlNow: string | undefined;
    const sandboxed = hostMode.mode === HostMode.Sandbox;
    const chooseApp = sandboxed ? sandboxChooser(say, async (workspace) => appChoicesIn(await factsOf(workspace))) : (apps: string[]) => askApp(apps.map((app) => ({ label: app || '.', app })));
    const phone = sandboxed ? undefined : editorPhone(root, { editorUrl: editor.url, appUrl: () => (appUrlNow), post: (message: ViewMessage) => void transport.send(message), connects: () => host.settings()[SettingKey.ConnectDevices] !== false, env: hostEnv, onPresence: peerCount.phone });
    const store = sandboxed ? async (key: Stored, value: unknown) => (key === Stored.App && rememberApp(process.env, typeof value === 'string' ? value : ''), host.store(key, value)) : host.store;
    const platform = { ...host, store, chooseApp, chooseScript: askScript, projectChoice: sandboxed ? ProjectChoice.Host : ProjectChoice.Switcher, phone: phone && shownAfter(phone.port, homeGone) };
    const orphans = killOrphans(memoOf(platform));
    const editing = inspectSession(platform, root, sandboxed ? arrivedApp(process.env, root) : null);
    session = editing;
    reshare = () => editing.reshare(basename(root));

    say(`feega: editing ${root}`);
    say(upLine(editor.url));
    const siteOf = async () => {
      await orphans;
      args.url && say(`feega: attaching to ${args.url}`);
      args.url || (await isPlainFolder(root)) || say('feega: starting its dev server…');
      const result = await (args.url ? editing.attachUrl(args.url) : editing.start());
      if ('refused' in result) {
        say(`feega: ${friendlyReason(result)}`);
      }
      if (editing.presence() === AppPresence.None) {
        say(NO_APP_LINE);

        return result;
      }
      if (!('refused' in result)) {
        say(result.attached ? `feega: attached to a dev server Feega did not start (${result.command}); app on ${result.url}` : `feega: started the dev server (${result.command}); app on ${result.url}`);
        say(`feega: preview of ${result.upstream} on ${result.url}`);
      }

      return result;
    };
    const opening = sandboxed ? sandboxOpen({ say, share: () => editing.share(basename(root)), site: siteOf }) : null;
    const site = async () => {
      const started = await (opening ? opening.site : siteOf());
      appUrlNow = 'refused' in started ? undefined : started.url;
    };
    void homeGone.then(() => phone?.connect());
    if (later) {
      say(readyLine(editor.url));
      void later.page.then(site);

      return true;
    }

    await site();
    say(readyLine(editor.url));
    const [shouldNotice, tip] = await Promise.all([
      noticeOnce({ platform, surface: NoticeSurface.Terminal, env: process.env }),
      terminalTip({ platform, roots: [root, args.dir], interactive: Boolean(process.stdout.isTTY) && !process.env.CI })
    ]);
    if (shouldNotice) {
      say(TERMINAL_NOTICE);
    }
    if (tip) {
      say(tip);
    }
    await opening?.shared;
    say(`\nOpen Feega → ${editor.url}`);
    if (opensBrowser(args.browser, interactive()) && !isHome(found)) {
      await platform.openExternal(editor.url);
    }

    return true;
  }

  async function editFolder(dir: string): Promise<EditResult> {
    const root = await projectRootAt(dir);

    return (await edit(root)) ? { ok: true } : { ok: false, reason: `Could not open ${root}.` };
  }

  const stop = async () => {
    setTimeout(() => process.exit(0), STOP_WITHIN_MS).unref();
    far?.stop();
    await waitingAi?.stop();
    await session?.stop();
    groupAway.close();
    await editor.close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  process.once('SIGHUP', stop);
  process.once('exit', stopSpawned);
  if (process.env[STARTED_BY_NPM]) {
    whenParentGone(stop);
  }
  if (process.env[STOP_ON_STDIN_END]) {
    desk.listen(process.stdin);
    process.stdin.once('end', stop).resume();
  }

  if (waitsForFiles && filesMark) {
    const post = (message: ViewMessage) => void transport.send(message);
    waitingAi = withStage(homeAi({ mode: HomeAiMode.ListOnly, post, keeper: machineOwner }), post);
    const waiting = waitTransport(transport, waitingAi);
    say(OPENS_NO_FILES);
    const earlyShare = ports.share.control({ onPresence: () => undefined, onAgents: () => undefined, onEnded: () => undefined });
    const outcome = await earlyShare
      .start({ dir: found, projectName: basename(found), editorUrl: editor.url })
      .then(() => ({ live: true as const }), (error: Error) => ({ live: false as const, reason: error.message }));
    say(outcome.live ? SHARE_LIVE : `feega: share failed: ${outcome.reason}`);
    say(upLine(editor.url));
    const end = await waitFiles(filesMark);
    if (end === WaitEnd.Timeout) {
      await waiting.refuse(FILES_NEVER_ARRIVED);
      waitingAi = null;
      await editor.close();
      return 1;
    }
    activeTransport = await waiting.handoff();
    waitingAi = null;
    if (!(await edit(found))) {
      await editor.close();
      return 1;
    }

    return KEEP_RUNNING;
  }
  if (args.waits) {
    waitingAi = homeAi({ account: homeAccountOf(account, accountApi), adapterDir: adapterDirOf(hostEnv), post: (message) => void transport.send(message), keeper: machineOwner });
    const post = (message: ViewMessage) => void transport.send(message);
    const waiting = waitTransport(transport, waitingAi, homeApps({ api: accountApi.apps, signedIn: async () => Boolean(await account.read()), post, openExternal: openUrl, log: say }));
    say(upLine(editor.url));
    const free = makeFreeFolder(homedir());
    const leaveHome = chatsFromHome(free);
    const ask = await folderFrom(process.stdin);
    process.env.PATH = ask.path;
    homeGone = leaveHome();
    if (dirKey(ask.dir) === dirKey(free)) {
      await homeGone;
    }
    activeTransport = await waiting.handoff();
    waitingAi = null;
    if (!(await edit(ask.dir))) {
      await editor.close();
      return 1;
    }

    return KEEP_RUNNING;
  }
  if (found === NoProject.Dashboard) {
    say(dashboardLine(editor.url));
    if (opensBrowser(args.browser, interactive())) {
      openUrl(editor.url);
    }
    return KEEP_RUNNING;
  }
  if (found === NoProject.Home) {
    say(homeLine(editor.url));
    say(NO_PROJECT_TIP);
    openUrl(editor.url);
    return KEEP_RUNNING;
  }
  if (!(await edit(found))) {
    await editor.close();
    return 1;
  }

  return KEEP_RUNNING;
}

main().then(
  (code) => code !== KEEP_RUNNING && process.exit(code),
  (error: Error) => {
    say(`feega: ${error.message}`);
    process.exit(1);
  }
);
