process.env.FEEGA_NO_AUTO_SETUP = '1';
import { insideFrame } from '../../npx/test/aim.mjs';
import { designsFake } from './designs-fake.mts';
import { shellOf } from '../src/app-shell.ts';
import { proposalInbox } from '../src/host/proposals/inbox.ts';
import { overviewOf } from '../src/host/proposals/overview.ts';
import { loadFlows } from '../src/host/flow-files.ts';
import { outbox as outboxOf } from '../src/host/swipes/outbox.ts';
import { swipesSession } from '../src/host/swipes/session.ts';
import { PROPOSALS_DIR } from '../src/host/proposals/proposal-store.ts';
import { watchUnder } from '../src/host/variants-watch.ts';
import { projectLive } from '../src/host/project-live.ts';
import { listVariants } from '../../packages/source-map/src/variants-store.ts';
import { flowsHost } from '../src/host/flows-host.ts';
import { flowMapHost } from '../src/host/flow-map-host.ts';
import { browserTargets, externalShot } from '../src/host/external-shot.ts';
import { previews as treePreviews } from '../src/host/parallel/previews.ts';
import { portAllocator } from '../src/host/parallel/ports.ts';
import { bundledLauncher } from '../src/host/bundled-launcher.ts';
import { replayVia } from '../src/host/flow-agent.ts';
import { viewAsker } from '../src/host/view-ask.ts';
import { externalPages } from '../src/host/external-pages.ts';
import { externalFront } from '../src/host/external-front.ts';
import type { Attached } from '../src/attachments.ts';
import { placeFiles } from '../src/host/ai/attachment-files.ts';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, type Page } from '@playwright/test';
import { fileEdits, type ManyAsk } from '../src/host/file-edits.ts';
import { newPage } from '../src/host/new-page.ts';
import { answer as answerBoards } from '../../packages/boards/src/files.ts';
import { ignoredProblems } from '../src/host/ignored-config.ts';
import { stylingOf } from '../src/host/styling.ts';
import { Attach, attachDev, startDev } from '../src/host/dev-server.ts';
import { InstallPolicy } from '../src/host/install-policy.ts';
import { dictation } from '../src/host/dictation/dictation.ts';
import { talkHost } from '../src/host/talk/talk-host.ts';
import { voiceSetup } from '../src/host/dictation/voice-setup.ts';
import { streamerOf, type Streamer } from '../src/host/dictation/streamer.ts';
import { HelperEventKind, type HelperEvent } from '../src/host/dictation/dictation-events.ts';
import { AgentAsk, Browser, DictationState, MessageOrigin, ResolveAs, ServerState, ToHost, ToView, type ChangeRow, type HostMessage, type ViewMessage, type EditAsk, type Pick, type PluginAsk, type TaskCard } from '../src/messages.ts';
import { pluginCalls } from '../src/host/plugin-calls.ts';
import { RestartWatch } from '../src/host/restart-watch.ts';
import { shownFor, watchServer } from '../src/host/server-watch.ts';
import { inside, liveAtOf, reader } from '@feega/live-edit/live-ask';
import { readProps } from '@feega/live-edit/read-props';
import { readVariants } from '@feega/live-edit/read-variants';
import type { MotionField } from '@feega/live-edit/framer-motion';
import { diffOf } from '../src/host/diff-preview.ts';
import { Gate, type ApplyAsk, type ReadAsk } from '../src/messages.ts';
import { classIndex, classesAt, classOf } from '../src/host/classes.ts';
import { classImpactOf, impactOf } from '../src/host/impact.ts';
import { blastOf } from '../src/host/blast.ts';
import { reviewOf } from '../src/host/change-diff.ts';
import { captureRegistry, diskShotStore } from '../src/host/visual/capture-registry.ts';
import { artifactFile, referencedFile } from '../src/host/artifact-files.ts';
import { reviewHost } from '../src/host/visual/review-host.ts';
import { usageIndex } from '../src/host/usages.ts';
import { SETTINGS, SettingKey } from '../src/settings.ts';
import { readRolesCache, rolesCacheFile, writeRolesCache } from '../src/host/design-roles-file.ts';
import type { MotionEdit } from '@feega/live-edit/motion-edit';
import { searchIcons } from '../src/host/icon-search.ts';
import { dataHost } from '../src/host/data/data-host.ts';
import { fakeRemotePorts } from './fixtures/real-data/fake-ports.ts';
import { navHost } from '../src/host/nav/nav-host.ts';
import { Audience } from '../src/host/data/data-model.ts';
import { profileHost, type AnswerInput, type ProfileView } from '../src/host/onboarding-profile.ts';
import { memoryProfileStore } from '../src/host/profile-store.ts';
import { memoryHost } from '../src/host/memory/memory-host.ts';
import { routineHost } from '../src/host/routines/host.ts';
import { askHost } from '../src/host/ask-first/ask-host.ts';
import { fixesOffer, panelSend } from '../src/host/ask-first/panel.ts';
import { rowOf } from '../src/host/routines/rows.ts';
import { profileChoices } from '../src/host/profile-usage.ts';
import { startFor } from '../../src/lib/onboarding/profile.ts';
import { Decision } from '../src/host/content/publish-policy.ts';
import { realPg } from '../src/host/data/pg-port.ts';
import type { PageShareApi } from '../src/host/data/page-share.ts';
import { realHttp } from '../src/host/data/source-http.ts';
import { previewQueue } from '../src/host/icon-previews.ts';
import { breakpointsOf } from '../src/host/breakpoints.ts';
import { themesOf } from '../src/host/themes.ts';
import { commentsHost, type CommentsCloud } from '../src/host/comments.ts';
import { guestComments, guestNameOf, inside } from '../src/host/guest-comments.ts';
import { pageApprovals } from '../src/host/page-approvals.ts';
import { fingerprintOf } from '../src/host/page-fingerprint.ts';
import { appendDesignRule } from '../src/host/design-rule.ts';
import { driftHost } from '../src/host/drift-host.ts';
import { viewOf } from '../src/host/design-view.ts';
import { driftExceptions } from '../src/host/design-config.ts';
import { auditedPaths } from '../src/audit.ts';
import { impeccableAudit } from '../src/host/design-audit/impeccable.ts';
import { filesIn, wiringOf } from '../src/host/wiring.ts';
import { textStyleOf } from '../src/host/text-style.ts';
import type { CommentDraft } from '../src/host/cloud-api.ts';
import { entriesOf, insertAskOf } from '../src/host/library.ts';
import { listRoutes, listedFiles } from '../src/host/project-routes.ts';
import { generatorPages, routeRuntime } from '../src/host/route-runtime.ts';
import { listComponents } from '../src/host/component-list.ts';
import { buildCatalog } from '../../packages/library/src/catalog.ts';
import type { AddPlace } from '@feega/live-edit/add-node';
import { AcpId, acpAgents } from '../src/host/ai/acp-agents.ts';
import { importHost } from '../src/host/import-chat/import-host.ts';
import { agentTools } from '../src/host/ai/agent-tools.ts';
import { agentImportHost, type ImportState } from '../src/host/agent-import/host.ts';
import { loadAgents } from '../src/host/agent-files.ts';
import { randomUUID } from 'node:crypto';
import { agentRuns } from '../src/host/agent-runs/runs.ts';
import { agentEntry } from '../src/host/agent-runs/entry.ts';
import { RunStatus } from '../src/host/agent-runs/run-view.ts';
import { gitWorktrees } from '../src/host/agent-runs/git-worktrees.ts';
import { gitRefs } from '../src/host/git-refs/git-refs.ts';
import { treesHost } from '../src/host/parallel/trees-host.ts';
import { runnerOf } from '../src/host/git-runner.ts';
import { WorktreeKind } from '../src/host/agent-runs/worktrees.ts';
import { editDestination, type Saved as SavedDestination } from '../src/host/edit-destination/controller.ts';
import { EditDestination, type EditEnding } from '../src/host/edit-destination/destination.ts';
import { gitEditTrees } from '../src/host/edit-destination/git-edit-trees.ts';
import { startBridge } from '../src/host/local-bridge/server.ts';
import { mailbox } from '../src/swarm/mailbox.ts';
import { signIn, type Choice } from '../src/host/chrome-session/sign-in.ts';
import type { Password } from '../src/host/chrome-session/read.ts';
import { agencyContent } from '../src/host/content/agency-content.ts';
import { localeInfo, translationTable, type LocaleAsk } from '../src/host/content/translations.ts';
import { copyImage, listImages, previewImage, previewsOf } from '../src/host/image-copy.ts';
import { seoRead } from '../src/host/content/seo.ts';
import { WRITING_OPS } from '../../packages/md-collections/src/types.ts';
import { collectionsHost } from '../src/host/collections/collections-host.ts';
import { MediaAttribute, type Placement } from '../src/host/content/agency-types.ts';
import type { BlockKind } from '../src/host/content/blocks.ts';
import { contentHost } from '../src/host/content/content-host.ts';
import { editGate } from '../src/host/share/gate.ts';
import { viewForVisitor } from '../src/host/share/view-filter.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { gitRepo } from '../src/host/git-session/git-cli.ts';
import { sessions } from '../src/host/git-session/sessions.ts';
import { aiChat, ReplyTo, type ChatRecord } from '../src/host/ai/ai-chat.ts';
import { imageStore } from '../src/host/ai/image-store.ts';
import { PageBridge } from '../src/host/dev-proxy.ts';
import { pageVariants } from '../src/host/page-variants.ts';
import { settingsGuard } from '../src/host/settings-safe/settings-guard.ts';
import { Reason } from '../src/host/settings-safe/snapshot.ts';
import { settingsUntracked } from '../src/host/settings-safe/settings-tracking.ts';
import { variantPreviews } from '../src/host/variant-proxy.ts';
import { tmpdir } from 'node:os';
import { Policy } from '../src/host/ai/permission-policy.ts';
import type { AgentEnv } from '../src/host/agents.ts';
import type { ImageRef, OpenAgent, Picture } from '../src/host/ai/agent-session.ts';
import type { AgentDef } from '../src/agents/agent-def.ts';

const catalog = buildCatalog(fileURLToPath(new URL('../../packages/library/items', import.meta.url)), fileURLToPath(new URL('../../packages/library/tokens.css', import.meta.url)));
const IMAGE_CAP_BYTES = 200 * 1024 * 1024;
const IDLE_AGENT_MS = 10 * 60 * 1000;
const PANEL_PORT = Number(process.env.PANEL_PORT ?? 5999);
const dist = fileURLToPath(new URL('../dist/webview/', import.meta.url));
const launcher = fileURLToPath(new URL('../dist/launcher/', import.meta.url));

const pageHtml = (theme: string, phone: boolean) => `<!doctype html><html><head><meta charset="utf-8">${phone ? `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>body{padding:0}</style>` : '<style>body{padding:0 20px}</style>'}<link rel="stylesheet" href="/panel.css">
<style>${theme}</style>
<script>window.acquireVsCodeApi = () => ({ postMessage: (m) => window.toHost(m) });</script>
</head><body class="vscode-dark"><div id="app"></div><script type="module" src="/panel.js"></script></body></html>`;

export const DARK = ':root{--vscode-editor-background:#1f1f1f;--vscode-foreground:#cccccc;--vscode-sideBar-background:#181818;--vscode-focusBorder:#0078d4;--vscode-font-family:-apple-system,system-ui,sans-serif}';
export const LIGHT = ':root{--vscode-editor-background:#ffffff;--vscode-foreground:#1f1f1f;--vscode-sideBar-background:#f8f8f8;--vscode-focusBorder:#0078d4;--vscode-font-family:-apple-system,system-ui,sans-serif}';

export type AiOverride = { env: () => AgentEnv; open: OpenAgent; agents?: () => Promise<AgentDef[]>; home?: string };

export type PhoneScreen = { width: number; height: number; engine?: 'chromium' | 'webkit' };

export type PanelOptions = { livePreviews?: boolean; phone?: PhoneScreen; trees?: (message: { kind: ToHost }) => Promise<boolean>; approvalExpiryMs?: number; pageShares?: PageShareApi; agentHome?: string; backupHome?: string; startupSwitch?: string; opensOnFlows?: boolean; session?: boolean; runs?: boolean; destination?: { project: string; saved?: SavedDestination; fallback?: EditDestination }; content?: 'client'; guest?: PhoneScreen; signIn?: { home: string; appDirs?: string[]; defaultBrowser?: () => Promise<Browser | null>; password: Password; openIn?: (browser: Browser, url: string) => unknown; icons?: (browsers: Browser[]) => Promise<Partial<Record<Browser, string>>> }; attach?: string; voiceSetup?: (post: (message: ViewMessage) => void) => ReturnType<typeof voiceSetup>; voice?: { spawn: (on: (event: HelperEvent) => void, recordTo: string) => Promise<{ stop: () => void }>; transcribe: (audio: string) => Promise<{ text: string; segments: { text: string; t: number; d: number }[] } | null>; stream: Streamer; audioFile: string } };

const CLIENT = { userId: 'client-1', name: 'Cleo Rossi', role: 'client' as const };
const GUEST = { userId: 'guest:harness', name: 'Guest', role: 'viewer' as const, guest: true as const };
const WEB = 'https://www.feega.app';

const shownFiles = new Set<string>();

export async function openPanel(appRoot: string, theme = DARK, cloud?: CommentsCloud, aiOverride?: AiOverride, options: PanelOptions = {}) {
  const running = options.attach ? await attachDev(appRoot, launcher, options.attach, null) : await startDev(appRoot, launcher, { log: (text: string) => void (process.env.PROBE && process.stdout.write(text)), installing: () => undefined, waiting: () => undefined, install: InstallPolicy.Auto, spawned: () => undefined, signal: new AbortController().signal }, '', Attach.Never);
  if ('refused' in running) {
    throw new Error(running.refused);
  }
  let variants: ReturnType<typeof pageVariants>;
  const notes: string[] = [];
  const book = options.session ? sessions({ repo: gitRepo(appRoot), warn: (text) => void notes.push(text) }) : undefined;
  const guard = options.backupHome ? await settingsGuard({ root: appRoot, home: options.backupHome }) : null;
  const edits = fileEdits(appRoot, undefined, undefined, undefined, () => variants?.active() ?? null, book);
  const preview = variantPreviews({ root: () => appRoot, plan: () => running.plan, launcher: () => launcher, bridge: () => PageBridge.Inject });
  variants = pageVariants({ root: () => appRoot, upstream: () => running.upstream, supported: () => true, proxy: preview.proxy, previews: preview.previews, write: (route, changes) => edits.page(route, changes) });
  const variantsWatching = variants.watch(() => undefined);
  const classes = classIndex(appRoot, {});
  const styling = await stylingOf(appRoot);

  const server = createServer(async (req, res) => {
    const name = (req.url ?? '/').slice(1).replace(/\?.*$/, '');
    if (!name || name === 'light' || name === 'guest') {
      res.writeHead(200, { 'content-type': 'text/html' }).end(pageHtml(name === 'light' ? LIGHT : theme, Boolean(options.phone) || name === 'guest'));
      return;
    }
    res.writeHead(200, { 'content-type': name.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(await readFile(join(dist, name)).catch(() => ''));
  }).listen(PANEL_PORT);

  const engine = options.phone?.engine === 'webkit' ? webkit : chromium;
  const browser = await engine.launch({ headless: process.env.HEADED !== '1', args: engine === chromium ? process.env.CHROME_ARGS?.split(' ').filter(Boolean) : undefined });
  const screen = options.phone ? { viewport: { width: options.phone.width, height: options.phone.height }, hasTouch: true } : { viewport: { width: 1440, height: 900 } };
  const page = await (await browser.newContext({ ...screen, deviceScaleFactor: Number(process.env.DSF ?? (options.phone && engine === chromium ? 1 : 2)), ...(process.env.VIDEO_DIR && options.phone ? { recordVideo: { dir: process.env.VIDEO_DIR, size: { width: options.phone.width, height: options.phone.height } } } : {}) })).newPage();
  if (process.env.PROBE) {
    page.on('console', (m) => console.log('console', m.text().slice(0, 800)));
    page.on('pageerror', (e) => console.log('pageerror', e.stack?.slice(0, 600)));
  }
  const guestPage = options.guest ? await (await browser.newContext({ viewport: { width: options.guest.width, height: options.guest.height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage() : null;
  const visitor = options.content === 'client' ? CLIENT : null;
  const gate = editGate();
  const refusals: string[] = [];
  const heardAloud = async () => ({ text: 'make this one bigger', segments: [{ text: 'make this one bigger', t: 500, d: 6000 }] });
  const fakeMic = async (on: (event: HelperEvent) => void) => {
    setTimeout(() => on({ kind: HelperEventKind.Ready, live: false }), 100);

    return { stop: () => void setTimeout(() => on({ kind: HelperEventKind.Exit }), 100) };
  };
  const spokenWords = 'make this one bigger'.split(' ');
  let wordsSoFar = 0;
  const streamed = streamerOf({ partial: async () => ({ text: spokenWords.slice(0, ++wordsSoFar).join(' '), segments: [] }), every: (run) => { const timer = setInterval(run, 500); return () => clearInterval(timer); }, clock: () => Date.now() });
  const stream: Streamer = (audio, on) => ((wordsSoFar = 0), streamed(audio, on));
  const setup = options.voiceSetup?.((m) => void deliver(m));
  void setup?.auto();
  const voice = dictation({ readiness: setup?.readiness ?? (async () => DictationState.Ready), recordingPath: () => (options.voice ? `${tmpdir()}/harness-${Date.now()}-${options.voice.audioFile}` : '/tmp/harness.caf'), spawn: options.voice?.spawn ?? fakeMic, transcribe: options.voice?.transcribe ?? heardAloud, stream: options.voice?.stream ?? stream, post: (m) => void deliver(m) });
  const talkFiles = new Map<string, string>();
  const talkSent: string[] = [];
  const talk = talkHost({
    root: () => appRoot,
    audioFile: options.voice?.audioFile ?? 'audio.caf',
    clock: () => new Date(),
    spawn: options.voice?.spawn ?? fakeMic,
    transcribe: options.voice?.transcribe ?? heardAloud,
    stream: options.voice?.stream ?? stream,
    files: { ensure: async () => undefined, write: async (path, text) => void talkFiles.set(path, text), remove: async (path) => void talkFiles.delete(path) },
    post: (m) => (m.kind === ToView.TalkDone && talkSent.push(m.text), void deliver(m))
  });
  const deliver = async (m: unknown) => {
    const seen = guestPage ? viewForVisitor(JSON.stringify(m), running.url.replace(/\/$/, ''), GUEST, WEB).text : null;
    await Promise.all([page.evaluate((msg) => window.postMessage(msg, '*'), m), seen && guestPage ? guestPage.evaluate((msg) => window.postMessage(msg, '*'), JSON.parse(seen)) : undefined]);
  };
  const refsHere = gitRefs({ root: () => appRoot, git: runnerOf('git'), gh: runnerOf('gh'), now: Date.now });
  const gitHere = async (args: string[]) => {
    const done = await runnerOf('git').run(appRoot, args);

    return { code: done.code, out: done.out.toString('utf8'), err: done.err };
  };
  const livePreviews = () => {
    const hooks = { log: () => undefined, installing: () => undefined, waiting: () => undefined, spawned: () => undefined, install: InstallPolicy.Skip, signal: new AbortController().signal };

    return treePreviews({
      ports: portAllocator({ first: 47900, count: 20, free: async () => true }),
      post: (list) => void deliver({ kind: ToView.TreePreview, previews: list }),
      start: async (dir, port) => {
        const started = await startDev(dir, launcher, hooks, '', Attach.Never, null, port);

        return 'refused' in started ? { reason: String(started.refused) } : { url: started.url, stop: started.stop };
      }
    });
  };
  const treesHere = treesHost({ git: gitHere, gh: null, here: () => appRoot, chats: () => [], runs: () => [], post: (message) => void deliver(message), task: async () => ({ outcome: 'failed', text: 'no' }) as never, open: async () => undefined, forgotten: async () => undefined, previews: (options.livePreviews ? livePreviews() : { ensure: async () => undefined, release: () => undefined }) as never, peeks: gitWorktrees(appRoot) });
  const profileServer = { signedIn: false, answers: null as AnswerInput | null, skipped: false, sent: [] as AnswerInput[], usage: [] as string[] };
  const profileStore = memoryProfileStore();
  const profileView = (): ProfileView => ({ pending: !profileServer.answers && !profileServer.skipped, answered: profileServer.answers !== null, ask: false, orgId: 'org1', canInvite: true, roles: ['developer'], start: startFor(null), max: 5 });
  const profile = profileHost({
    api: {
      onboarding: async () => profileView(),
      answerOnboarding: async (input) => (profileServer.sent.push(input), (profileServer.answers = input), profileView()),
      skipOnboarding: async () => ((profileServer.skipped = true), profileView())
    },
    signedIn: async () => profileServer.signedIn,
    store: profileStore,
    now: Date.now,
    shown: (view) => void reply({ kind: ToView.Profile, profile: view }),
    invited: () => undefined,
    onanswered: (answers) => void profileServer.usage.push(...profileChoices(answers)),
    onskipped: () => void profileServer.usage.push('skipped')
  });
  const signInProfile = async () => {
    profileServer.signedIn = true;
    await profile.show();
  };
  const reply = (m: unknown) => {
    if (!visitor) {
      return deliver(m);
    }
    const seen = viewForVisitor(JSON.stringify(m), running.url.replace(/\/$/, ''), visitor, WEB).text;
    return seen ? deliver(JSON.parse(seen)) : undefined;
  };
  const designsAsk = process.env.DESIGNS_FAKE ? await designsFake(async (answer) => void reply({ kind: ToView.Designs, answer })) : null;
  const pageRoutes = routeRuntime({
    base: () => running.upstream,
    enabled: () => true,
    files: async () => generatorPages(await listedFiles(appRoot)),
    shown: async (routes) => void reply({ kind: ToView.Routes, routes })
  });
  const settingValues = new Map<SettingKey, unknown>(SETTINGS.map((r) => [r.key, r.key === SettingKey.Motion && process.env.MOTION_ON ? true : r.key === SettingKey.Layout && process.env.LAYOUT_CHAT ? 'chat' : r.fallback]));
  const settingsShown = async () => reply({ kind: ToView.Settings, values: Object.fromEntries(settingValues), facts: { version: '0.1.0', framework: 'sveltekit', styling }, shell: shellOf(await readFile(join(appRoot, 'package.json'), 'utf8').catch(() => ''), await readdir(appRoot).catch(() => [])) });
  let closed = false;
  void watchServer({ started: running, restarts: new RestartWatch(), current: () => !closed, act: (step) => shownFor(step, { info: undefined, output: '', exit: null, upstream: running.upstream, attached: false }).forEach(reply) });
  const picks = new Map<number, (p: Pick | null) => void>();
  const saves: unknown[] = [];
  const copied: string[] = [];
  const auditPaths = async () => reply({ kind: ToView.AuditPaths, paths: auditedPaths(await filesIn(appRoot)) });
  const viewAsks = viewAsker((m) => void reply(m));
  const shootExternal = externalShot({ launch: bundledLauncher(fileURLToPath(new URL('../dist/launcher', import.meta.url))), targets: browserTargets(), timeoutMs: 30_000 });
  const flows = flowsHost({ root: () => appRoot, post: reply, replay: replayVia((slug) => viewAsks.ask(AgentAsk.ReplayFlow, false, 300_000, undefined, undefined, slug)) });
  const flowBridge = () => startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, flows: { save: flows.saveForAgent } });
  const proposalsNow = proposalInbox(() => appRoot, { has: async (id) => (await listVariants(appRoot)).some((v) => v.id === id), apply: variants.apply, discard: variants.discard });
  const proposalsShown = async (refused?: string) => {
    const proposals = await proposalsNow.ready();
    return reply({ kind: ToView.Proposals, proposals, refused, overview: await overviewOf(appRoot, proposals, await proposalsNow.decided()) });
  };
  const proposalsWatching = watchUnder(PROPOSALS_DIR)(appRoot, () => void proposalsShown());
  const swipeTasks: string[] = [];
  const swipeRuns: never[] = [];
  const swipeOffers: never[] = [];
  const swipeOutbox = outboxOf({ root: () => appRoot, deliver: async () => ({ ok: true }), now: Date.now, newId: () => Math.random().toString(36).slice(2, 10) });
  const swipesNow = swipesSession({
    root: () => appRoot,
    now: Date.now,
    proposals: { ready: () => proposalsNow.ready(), shapes: async (ready) => (await overviewOf(appRoot, ready, [])).shape, accept: (id) => proposalsNow.accept(id), discard: (id) => proposalsNow.discard(id), undo: (id) => proposalsNow.undo(id) },
    runs: { list: () => swipeRuns, approve: async () => undefined, reject: async () => undefined },
    offers: { pending: async () => swipeOffers, heard: async () => ({ kind: 'none' }) as never },
    routines: async () => [],
    flowFindings: async () => (await loadFlows(appRoot, () => Promise.resolve(null))).flatMap(({ flow }) => (flow.findings ?? []).map((finding) => ({ flow: flow.name, finding, box: flow.steps[finding.step]?.box ?? null }))),
    outgoing: swipeOutbox,
    task: async (agent, text) => void swipeTasks.push(`${agent}: ${text}`),
    openChat: () => undefined
  });
  const swipesShown = async () => reply({ kind: ToView.Swipes, cards: await swipesNow.deck() });
  const swipesDecided = async (rid: string, work: () => Promise<{ ok: true } | { ok: false; reason: string }>) => {
    const out = await work();
    await proposalsShown();
    reply({ kind: ToView.SwipesOutcome, rid, ok: out.ok, ...(out.ok ? {} : { reason: out.reason }) });
    await swipesShown();
  };
  const filesWatching = projectLive({ appRoot: () => appRoot, routes: async () => pageRoutes.overlay(await listRoutes(appRoot)), components: async () => [], post: (m) => void reply(m) });
  filesWatching.watch();
  const externals = externalPages({ bridgeDir: () => launcher });
  const front = externalFront({ served: () => running, bridgeDir: () => launcher, wanted: () => externals.count() > 0 });
  let savedWindows: unknown;
  let savedHeight: unknown;
  const showApp = async () => reply({ kind: ToView.App, url: (await variants.activeUrl()) ?? (await front.url()) ?? running.url, styling, prefs: options.opensOnFlows ? null : ({ editorMode: 'design', chatWindows: savedWindows, pageHeight: savedHeight } as never), breakpoints: await breakpointsOf(appRoot), themes: await themesOf(appRoot) });
  const comments = commentsHost(cloud, reply, () => [], async (line) => (await appendDesignRule(appRoot, line), auditPaths()), guestComments({ now: Date.now, newId: () => randomUUID().slice(0, 8), root: appRoot }));
  const approvals = pageApprovals({ now: Date.now, fingerprint: fingerprintOf(appRoot) });
  const showApprovals = async () => reply({ kind: ToView.PageApprovals, pages: await approvals.list() });
  const blasts = new Map<number, unknown>();
  const texts = new Map<number, { was: string; now: string }>();
  const shots = captureRegistry({ store: diskShotStore(join(appRoot, '.feega/visual')) });
  await shots.load();
  let rows: ChangeRow[] = [];
  const usages = usageIndex(appRoot);
  const history = async () => {
    rows = edits.history().map((c) => ({ ...c, agent: c.prop === 'agent', ...reviewOf(c, edits.changesOf(c.id)), ...(blasts.has(c.id) ? { blast: blasts.get(c.id) } : {}), ...(shots.has(c.id) ? { shots: true } : {}), ...(texts.has(c.id) ? { text: texts.get(c.id) } : {}), ...(reviewing.of(c.id) ? { review: reviewing.of(c.id) } : {}) })) as ChangeRow[];
    await reply({ kind: ToView.History, changes: rows, canUndo: edits.canUndo(), canRedo: edits.canRedo() });
    const view = await book?.view();
    view && (await reply({ kind: ToView.Session, view }));
  };
  const runPlugin = pluginCalls({
    root: appRoot,
    appDir: () => '',
    fetch,
    propose: async (proposal, appDir) => {
      const out = await edits.proposal(proposal, appDir);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: '' } : { kind: ToView.Edited, ok: false, reason: out.reason });
      return out;
    }
  });
  const reviewing = reviewHost({
    row: (id) => rows.find((r) => r.id === id),
    shot: (id) => shots.get(id),
    ask: async (prompt, images) => (ai ? ai.send(prompt, null, images) : { error: 'no agent' }),
    changed: () => void history()
  });
  let aiPolicy = Policy.Ask;
  let aiStored: ChatRecord[] = [];
  const installedAdapters = new Set<string>();
  const flowsWatching = flows.watch();
  const applied = async (changes: Parameters<typeof edits.agentApply>[0], by: { agent: string; summary: string }) => {
    const out = await edits.agentApply(changes, by.agent, by.summary);
    await history();
    await filesWatching.reported(changes.map(({ path }) => path));
    return out.ok ? ({ ok: true } as const) : ({ ok: false, reason: out.reason } as const);
  };
  const runs = options.runs
    ? agentRuns({
        worktrees: gitWorktrees(appRoot),
        base: async () => (await book?.tip()) ?? null,
        working: (path) => readFile(join(appRoot, path)).catch(() => null),
        apply: applied,
        post: (list) => void (reply({ kind: ToView.AgentRuns, runs: list }), entry.listed(list.map((run) => ({ id: run.id, working: run.status === RunStatus.Working })))),
        newId: () => randomUUID().slice(0, 8)
      })
    : undefined;
  const entry = agentEntry({ find: (id) => runs?.enterable(id) ?? null, where: () => appRoot, useRoot: () => new Promise((done) => setTimeout(done, Number(process.env.USE_ROOT_DELAY_MS ?? 0))), post: (entered) => void reply({ kind: ToView.AgentEntered, entered }), moving: (state) => void reply({ kind: ToView.TreeSwitch, state }) });
  const wanted = options.destination ?? (options.session ? { project: appRoot } : undefined);
  let kept = wanted?.saved;
  const destination = wanted
    ? editDestination({
        trees: gitEditTrees(wanted.project),
        worktrees: gitWorktrees(wanted.project, process.env, WorktreeKind.Edit),
        stored: { load: () => kept, save: (saved) => void (kept = saved) },
        fallback: () => wanted?.fallback ?? EditDestination.CurrentBranch,
        pending: async () => (await book?.view())?.changes ?? 0,
        settle: async () => void (await book?.apply()),
        useRoot: async () => undefined,
        confirm: async () => true,
        notify: (text) => void notes.push(text),
        open: (url) => void notes.push(`open ${url}`),
        post: (view) => void reply({ kind: ToView.EditDestination, view }),
        newId: () => randomUUID().slice(0, 4)
      })
    : undefined;
  let importState: ImportState = { ignored: [], asked: false };
  const sendDefs = async () => void reply({ kind: ToView.AgentDefs, agents: await loadAgents(appRoot) });
  const agentImporting = agentImportHost({ root: () => appRoot, home: options.agentHome ?? '/nonexistent', installed: () => ['claude', 'codex'], fallback: () => 'claude', state: { load: () => importState, save: (next) => void (importState = next) }, post: reply, sendDefs });
  const ai = aiOverride
    ? aiChat({
        ...aiOverride,
        runs,
        idleMs: IDLE_AGENT_MS,
        root: () => appRoot,
        agents: aiOverride.agents ?? (async () => []),
        mcp: () => [],
        record: async (path, before, after, agent) => void (await edits.agentRecord(path, before, after, agent)),
        attachments: (dir, chat, files) => placeFiles({ root: dir, chat, files }),
        images: imageStore({ dir: process.env.CHAT_IMAGES_DIR ?? join(tmpdir(), 'feega-harness-images'), maxBytes: IMAGE_CAP_BYTES }),
        alerts: { raise: async () => undefined, clear: () => undefined },
        confirm: async () => true,
        where: (dir) => `project: ${dir}`,
        view: () => null,
        roles: () => readRolesCache(rolesCacheFile(appRoot)),
        adapters: { ready: (id) => installedAdapters.has(id), install: async (id) => void installedAdapters.add(id), launch: () => ({ command: process.execPath, args: [] }) },
        post: reply,
        policy: { get: () => aiPolicy, set: (next) => (aiPolicy = next) },
        store: { load: () => aiStored, save: (records) => void (aiStored = records) },
        now: Date.now,
        ...(options.approvalExpiryMs && { approvalExpiryMs: () => options.approvalExpiryMs! }),
        newId: randomUUID,
        created: () => undefined,
        configured: () => undefined,
        write: async (path, content, agent) => {
          await edits.agentWrite(path, content, agent);
          await history();
        }
      })
    : null;
  const chatImport = ai && aiOverride ? importHost({ home: () => aiOverride.home ?? '/nonexistent', cwd: () => appRoot, installed: () => acpAgents(aiOverride.env()).filter((agent) => agent.installed).map((agent) => agent.id), start: ai.importChat, post: reply }) : null;
  const asks = ai
    ? askHost({
        root: () => appRoot,
        say: (agent, text) => ai.announce(agent, text),
        usage: (agent) => ai.usageOf(agent),
        run: { task: async (agent, text, by) => void (await ai.task(agent, text, by.connect ?? [], by.task)), wake: async () => undefined, routine: async () => undefined }
      })
    : null;
  const previewIcons = previewQueue(fetch, (name, svg) => reply({ kind: ToView.IconPreview, name, svg }));

  let signedChoice: Choice | null = null;
  const browserSession = options.signIn
    ? signIn({ ...options.signIn, target: () => (running.jar ? { jar: running.jar, upstream: running.upstream } : null), choice: { get: () => signedChoice, set: async (value) => void (signedChoice = value) }, post: (sign) => reply({ kind: ToView.BrowserSignIn, sign }) })
    : null;

  let audience = Audience.Agency;
  const agency = agencyContent({ root: appRoot, edits });
  const collections = collectionsHost({ root: () => appRoot, appRoot: () => appRoot, today: () => '2026-12-09', saveImage: copyImage, showImage: previewImage });
  const nav = navHost({ root: () => appRoot, post: reply });
  const data = dataHost({ root: () => appRoot, fence: () => process.env.DATA_FENCE ?? appRoot, appUrl: () => running.url, post: reply, pg: realPg, http: realHttp, writes: async () => Decision.Auto, collections: async () => (await collections.list()).map(({ id, dir }) => ({ id, dir })), connections: { ports: fakeRemotePorts(Date.now()) }, pageShares: options.pageShares });
  const content = contentHost({ root: appRoot, edits, editsAt: (dir) => fileEdits(dir), git: nodeGit(appRoot), post: reply, today: () => '2026-12-07', author: () => ({ name: CLIENT.name, email: 'cleo@client.example' }) });

  const swarmBox = mailbox({ send: (persona, action) => void reply({ kind: ToView.SwarmAct, persona, action }), waitMs: 20000 });
  const swarmBridge = () => startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, swarm: { next: swarmBox.next, act: swarmBox.act } });

  const drift = driftHost({ root: () => appRoot, edits: () => edits, post: reply, written: async () => undefined, designShown: () => designShown() });
  const designShown = async () => {
    const { signal } = new AbortController();
    const pass = await edits.designPass(await driftExceptions(appRoot), signal);
    if (!pass) {
      return;
    }
    reply({ kind: ToView.Design, items: viewOf(pass.items) });
    await drift.show(pass, signal);
  };
  const agentMemory = memoryHost({ root: () => appRoot, chat: () => null, confirm: async () => false, now: Date.now, newId: () => randomUUID().slice(0, 8), waitMs: 1 });
  const routines = routineHost({ root: () => appRoot, wake: () => ({}) as never, ask: async (offer) => void (await asks?.propose(offer)) });
  const hostHandler = async (m: { kind: ToHost; from?: string; to?: string; google?: boolean; family?: string; ask?: EditAsk; id?: number | string; pick?: Pick | null; query?: string; names?: string[]; text?: string; draft?: CommentDraft; at?: string; place?: string }, speaker: typeof CLIENT | typeof GUEST | null = visitor) => {
    if (options.trees && (await options.trees(m))) {
      return;
    }
    if (speaker && !gate.check(speaker, m).ok) {
      refusals.push(m.kind);
      return;
    }
    if (m.kind === ToHost.Data || m.kind === ToHost.DataRun || m.kind === ToHost.DataWrite || m.kind === ToHost.Dashboards || m.kind === ToHost.DashboardRun || m.kind === ToHost.ActionPrepare || m.kind === ToHost.ActionEnable || m.kind === ToHost.ActionConfirm || m.kind === ToHost.FnApprove || m.kind === ToHost.TableEdit || m.kind === ToHost.PageShare || m.kind === ToHost.PageUnshare || m.kind === ToHost.PageAuto) {
      await data.handle(m as unknown as Parameters<typeof data.handle>[0], audience);
      return;
    }
    if (m.kind === ToHost.ImagesList) {
      const urls = await listImages(appRoot);
      reply({ kind: ToView.ProjectImages, urls, previews: await previewsOf(appRoot, urls) });
      return;
    }
    if (designsAsk && m.kind === ToHost.DesignsFiles) {
      await designsAsk.files(m.project);
      return;
    }
    if (designsAsk && m.kind === ToHost.DesignsFile) {
      await designsAsk.file(m.file);
      return;
    }
    if (designsAsk && m.kind === ToHost.DesignsPictures) {
      await designsAsk.pictures(m.file, m.ids);
      return;
    }
    if (m.kind === ToHost.RolesWrite) {
      await writeRolesCache(rolesCacheFile(appRoot), m.block);
      return;
    }
    if (m.kind === ToHost.Nav || m.kind === ToHost.NavWrite) {
      await nav.handle(m);
      return;
    }
    if (await content.handle(m as unknown as Parameters<typeof content.handle>[0])) {
      return;
    }
    const swarmMessage = m as unknown as Extract<HostMessage, { kind: ToHost.SwarmBegin | ToHost.SwarmTurn | ToHost.SwarmFinish | ToHost.SwarmStop }>;
    if (swarmMessage.kind === ToHost.SwarmBegin) {
      swarmBox.begin(swarmMessage.personas);
    }
    if (swarmMessage.kind === ToHost.SwarmTurn) {
      swarmBox.offer(swarmMessage.turn);
    }
    if (swarmMessage.kind === ToHost.SwarmFinish) {
      swarmBox.finish(swarmMessage.result);
    }
    if (swarmMessage.kind === ToHost.SwarmStop) {
      swarmBox.stop();
    }
    const designMessage = m as unknown as HostMessage;
    if (designMessage.kind === ToHost.DesignRead) {
      await designShown();
      return;
    }
    if (designMessage.kind === ToHost.DriftLink) {
      await drift.link(designMessage.scope, designMessage.token, designMessage.at);
      return;
    }
    if (designMessage.kind === ToHost.DriftExcept) {
      await drift.except(designMessage.scope, designMessage.token, designMessage.at);
      return;
    }
    if (designMessage.kind === ToHost.IgnoreProblems) {
      await edits.problemsIgnored(designMessage.op, designMessage.entries);
      await reply({ kind: ToView.Ignored, entries: await ignoredProblems(appRoot) });
      return;
    }
    if (designMessage.kind === ToHost.ButtonExcept) {
      await drift.exceptButton(designMessage.at);
      return;
    }
    const variantsShown = async (refused?: string) => reply({ kind: ToView.PageVariants, view: await variants.view(), refused });
    const appShown = showApp;
    if (m.kind === ToHost.PageVariantsList) {
      await variantsShown();
    }
    if (m.kind === ToHost.PageVariantUse) console.log("USE", m.id, new Error().stack?.split("\n").length);
    if (m.kind === ToHost.PageVariantNew || m.kind === ToHost.PageVariantUse) {
      await (m.kind === ToHost.PageVariantNew ? variants.create(m.name as string, m.route as string) : variants.use(m.id as string | null));
      await appShown();
      await variantsShown();
    }
    if (m.kind === ToHost.PageVariantApply) {
      const out = await variants.apply(m.id as string);
      await history();
      await appShown();
      await variantsShown(out.ok ? undefined : out.reason);
    }
    const memoryAsk = m as unknown as Extract<HostMessage, { kind: ToHost.MemoryAsk | ToHost.MemorySave | ToHost.MemoryDecide }>;
    if (memoryAsk.kind === ToHost.MemoryAsk) {
      reply({ kind: ToView.Memory, memory: await agentMemory.view(memoryAsk.slug) });
    }
    if (memoryAsk.kind === ToHost.MemorySave) {
      reply({ kind: ToView.Memory, memory: await agentMemory.edit(memoryAsk) });
    }
    if (memoryAsk.kind === ToHost.MemoryDecide) {
      await agentMemory.decide(memoryAsk.id, memoryAsk.approve);
      reply({ kind: ToView.Memory, memory: await agentMemory.view(memoryAsk.slug) });
    }
    if (m.kind === ToHost.RoutinesList) {
      reply({ kind: ToView.Routines, routines: (await routines.list()).map(rowOf) });
    }
    if (m.kind === ToHost.SwipesList) {
      await swipesShown();
    }
    if (m.kind === ToHost.SwipesRun) {
      await swipesDecided(m.rid as string, () => swipesNow.run(m.card as never, m.decision as never));
    }
    if (m.kind === ToHost.SwipesRevert) {
      await swipesDecided(m.rid as string, () => swipesNow.revert(m.card as never, m.decision as never));
    }
    if (m.kind === ToHost.SwipesHush) {
      await swipesNow.hush({ agent: m.agent as string | undefined, kind: m.cardKind as never });
      await swipesShown();
    }
    if (m.kind === ToHost.ProposalsList) {
      await proposalsShown();
    }
    if (m.kind === ToHost.ProposalAccept) {
      const out = await proposalsNow.accept(m.id as string);
      await history();
      await appShown();
      await variantsShown();
      await proposalsShown(out.ok ? undefined : out.reason);
    }
    if (m.kind === ToHost.ProposalDiscard) {
      await proposalsNow.discard(m.id as string);
      await appShown();
      await variantsShown();
      await proposalsShown();
    }
    if (m.kind === ToHost.Boards) {
      await reply({ kind: ToView.BoardsReply, id: m.id, ...(await answerBoards(appRoot, m.ask as never, fetch)) } as never);
    }
    if (m.kind === ToHost.NewPage) {
      const made = await newPage(reader(appRoot), { route: m.route as string, item: m.item as string | null, catalog: null, pro: (() => Promise.reject(new Error('no library'))) as never });
      const out = made.ok ? await edits.page(made.route, made.changes) : made;
      await history();
      await appShown();
      out.ok && made.ok ? await reply({ kind: ToView.PageCreated, route: made.route }) : await reply({ kind: ToView.Edited, ok: false, reason: 'Page not created' } as never);
    }
    if (m.kind === ToHost.PageVariantShare) {
      await variants.share(m.id as string, m.shared as boolean);
      await variantsShown();
    }
    if (m.kind === ToHost.PageVariantToPage) {
      const out = await variants.toPage(m.id as string, m.route as string, m.shared as never, (m as { dynamic?: never }).dynamic);
      saves.push(out);
      await history();
      await appShown();
      out.ok && (await reply({ kind: ToView.PageCreated, route: out.route }));
      await variantsShown(out.ok ? undefined : out.reason);
    }
    if (m.kind === ToHost.EditDestination) {
      await destination?.choose((m as unknown as { destination: EditDestination }).destination);
    }
    if (m.kind === ToHost.EditEnd) {
      await destination?.end((m as unknown as { ending: EditEnding }).ending);
    }
    if (m.kind === ToHost.DictateProbe) {
      await voice.probe();
    }
    if (m.kind === ToHost.TalkStart) {
      (await (setup?.ready() ?? true)) && (await talk.start());
    }
    if (m.kind === ToHost.TalkStop) {
      talk.stop(m.events);
    }
    if (m.kind === ToHost.TalkCancel) {
      talk.cancel();
    }
    if (m.kind === ToHost.DictateStart) {
      await voice.start();
    }
    if (m.kind === ToHost.DictateStop) {
      voice.stop();
    }
    if (m.kind === ToHost.ProfileAnswer) {
      await profile.answer({ role: m.role, setting: m.setting, teamSize: m.teamSize, foundVia: m.foundVia });
    }
    if (m.kind === ToHost.ProfileSkip) {
      await profile.skip();
    }
    if (m.kind === ToHost.AgentDefsList) {
      await sendDefs();
    }
    if (m.kind === ToHost.AgentsFoundList) {
      await agentImporting.changed();
    }
    if (m.kind === ToHost.AgentImportAdd) {
      await agentImporting.add(m.refs);
    }
    if (m.kind === ToHost.AgentImportIgnore) {
      await agentImporting.ignore(m.refs);
    }
    if (m.kind === ToHost.AgentImportAsked) {
      await agentImporting.answered();
    }
    if (m.kind === ToHost.Prefs) {
      savedWindows = (m as unknown as { prefs: { chatWindows?: unknown } }).prefs.chatWindows;
      savedHeight = (m as unknown as { prefs: { pageHeight?: unknown } }).prefs.pageHeight;
    }
    if (m.kind === ToHost.Ready) {
      await agentImporting.changed();
      await destination?.resume();
      await showApp();
      await reply({ kind: ToView.Server, state: ServerState.Running });
      await browserSession?.attach();
      running.onLogin?.((path) => void browserSession?.loginSeen(path));
      await comments.show();
      await settingsShown();
      await profile.show();
    }
    if (m.kind === ToHost.SignInSync) {
      await browserSession?.sync((m as unknown as { browser: Browser }).browser);
    }
    if (m.kind === ToHost.SignInOpenApp) {
      await browserSession?.open((m as unknown as { browser: Browser }).browser);
    }
    if (m.kind === ToHost.SignInLogin) {
      await browserSession?.loginSeen();
    }
    if (m.kind === ToHost.SignInForget) {
      await browserSession?.forget();
    }
    if (m.kind === ToHost.SignInSkip) {
      await browserSession?.skip();
    }
    if (m.kind === ToHost.Setting) {
      settingValues.set(m.key as SettingKey, m.value);
      await settingsShown();
    }
    if (m.kind === ToHost.ContentProbe) {
      const ask = m as unknown as { id: number; at: string; instances: number; locale?: LocaleAsk };
      await reply({ kind: ToView.ContentProbed, id: ask.id, probe: await agency.probe(ask.at, ask.instances, ask.locale) });
    }
    if (m.kind === ToHost.LocaleList) {
      await reply({ kind: ToView.Locales, info: await localeInfo(appRoot, (m as unknown as { locale: LocaleAsk }).locale) });
    }
    if (m.kind === ToHost.CollectionsList) {
      await reply({ kind: ToView.Collections, collections: await collections.list() });
    }
    if (m.kind === ToHost.Entry) {
      const ask = m as unknown as Extract<HostMessage, { kind: ToHost.Entry }>;
      const out = await collections.answer(ask.ask);
      await reply({ kind: ToView.EntryReply, id: ask.id, ...out });
      out.ok && WRITING_OPS.has(ask.ask.op) && (await reply({ kind: ToView.Collections, collections: await collections.list() }));
    }
    if (m.kind === ToHost.TranslationsList) {
      await reply({ kind: ToView.Translations, table: await translationTable(appRoot, (m as unknown as { locale: LocaleAsk }).locale) });
    }
    if (m.kind === ToHost.TranslationWrite) {
      const ask = m as unknown as Extract<HostMessage, { kind: ToHost.TranslationWrite }>;
      const out = await edits.cell(ask.cell);
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written } : { kind: ToView.Edited, ok: false, reason: out.reason });
      await reply({ kind: ToView.Translations, table: await translationTable(appRoot, ask.locale) });
    }
    if (m.kind === ToHost.SeoRead) {
      const ask = m as unknown as Extract<HostMessage, { kind: ToHost.SeoRead }>;
      await reply({ kind: ToView.Seo, route: ask.route, seo: await seoRead(appRoot, ask.route, ask.locale) });
    }
    if (m.kind === ToHost.SeoWrite) {
      const ask = m as unknown as Extract<HostMessage, { kind: ToHost.SeoWrite }>;
      const out = await edits.seo({ route: ask.route, changes: ask.changes, context: ask.locale });
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written } : { kind: ToView.Edited, ok: false, reason: out.reason });
      await reply({ kind: ToView.Seo, route: ask.route, seo: await seoRead(appRoot, ask.route, ask.locale) });
    }
    if (m.kind === ToHost.SeoUpload) {
      const ask = m as unknown as Extract<HostMessage, { kind: ToHost.SeoUpload }>;
      const copiedImage = await copyImage(appRoot, ask.name, Buffer.from(ask.data, 'base64'));
      await reply(copiedImage.ok ? { kind: ToView.SeoImage, src: copiedImage.url } : { kind: ToView.Edited, ok: false, reason: copiedImage.reason });
    }
    if (m.kind === ToHost.ContentInsert || m.kind === ToHost.ContentMedia) {
      const ask = m as unknown as { at: string; block: BlockKind; placement: Placement; attribute: MediaAttribute; value: string };
      const out = m.kind === ToHost.ContentInsert ? await agency.insert(ask.at, ask.block, ask.placement) : await agency.media(ask.at, ask.attribute, ask.value);
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written, select: out.selected } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    }
    if (m.kind === ToHost.ContentUpload) {
      const ask = m as unknown as { at: string; name: string; data: string };
      const copiedImage = await copyImage(appRoot, ask.name, Buffer.from(ask.data, 'base64'));
      const out = copiedImage.ok ? await agency.media(ask.at, MediaAttribute.Src, copiedImage.url) : copiedImage;
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: 'written' in out ? out.written : '' } : { kind: ToView.Edited, ok: false, reason: out.reason });
    }
    if (m.kind === ToHost.AiList) {
      ai?.list();
    }
    if (m.kind === ToHost.ImportList) {
      await chatImport?.list();
    }
    if (m.kind === ToHost.ImportSession) {
      await chatImport?.session(m as unknown as Parameters<NonNullable<typeof chatImport>['session']>[0]);
    }
    if (m.kind === ToHost.ImportText) {
      await chatImport?.text(m as unknown as Parameters<NonNullable<typeof chatImport>['text']>[0]);
    }
    if (m.kind === ToHost.AiStart) {
      const slug = (m as unknown as { slug?: string }).slug;
      await ai?.start((m as unknown as { agent: AcpId }).agent, slug ? { slug, prompt: '' } : null, undefined, (m as unknown as { request?: string }).request);
    }
    if (m.kind === ToHost.AiSwitch) {
      const switching = m as unknown as { agent: AcpId; chat?: string };
      await ai?.switchAgent(switching.agent, switching.chat);
    }
    if (m.kind === ToHost.AiSend && ai && asks) {
      void panelSend({ asks, ai, roleOf: async () => null, authored: ({ origin, task }) => (origin === MessageOrigin.Feega ? { origin, task } : undefined) })(m as unknown as Parameters<ReturnType<typeof panelSend>>[0]);
    }
    if (m.kind === ToHost.Propose && asks) {
      await asks.propose(fixesOffer(m as unknown as Parameters<typeof fixesOffer>[0]));
    }
    if (m.kind === ToHost.AgentRunApprove) {
      await runs?.approve(m.id as string);
    }
    if (m.kind === ToHost.AgentRunEnter) {
      await entry.enter(m.id as string);
    }
    if (m.kind === ToHost.AgentRunLeave) {
      await entry.leave();
    }
    if (m.kind === ToHost.AgentRunReject) {
      await runs?.reject(m.id as string);
    }
    if (m.kind === ToHost.GitRefs) {
      reply({ kind: ToView.GitRefs, found: await refsHere.lookup((m as unknown as { tokens: string[] }).tokens) });
    }
    if (m.kind === ToHost.GitRefCard) {
      const token = (m as unknown as { token: string }).token;
      reply({ kind: ToView.GitRefCard, token, card: await refsHere.card(token) });
    }
    if (m.kind === ToHost.GitRefSee) {
      const asked = m as unknown as { token: string; confirmed: boolean };
      reply({ kind: ToView.GitRefSee, see: await refsHere.see(asked.token, asked.confirmed) });
    }
    if (m.kind === ToHost.Trees) {
      await treesHere.show();
    }
    if (m.kind === ToHost.TreeCompare && options.livePreviews) {
      treesHere.compare((m as unknown as { paths: string[] }).paths);
    }
    if (m.kind === ToHost.TreePeek) {
      await treesHere.peek((m as unknown as { branch: string }).branch);
    }
    if (m.kind === ToHost.FileRefs) {
      const paths = (m as unknown as { paths: string[] }).paths;
      const found = await Promise.all(paths.map((path) => referencedFile(appRoot, path)));
      found.forEach((file) => file !== null && shownFiles.add(file));
      reply({ kind: ToView.FileRefs, resolved: Object.fromEntries(paths.map((path, at) => [path, found[at]])) });
    }
    if (m.kind === ToHost.ArtifactGet) {
      const file = (m as unknown as { file: string }).file;
      reply({ kind: ToView.ArtifactData, file, artifact: shownFiles.has(file) ? await artifactFile(appRoot, file) : null });
    }
    if (m.kind === ToHost.AiImageGet) {
      await ai?.image((m as unknown as { image: ImageRef }).image);
    }
    if (m.kind === ToHost.AiAnswer) {
      ai?.answer(m.id as string, (m as unknown as { optionId: string | null }).optionId);
    }
    if (m.kind === ToHost.AiMode) {
      await ai?.setMode(m.id as string);
    }
    if (m.kind === ToHost.AiConfig) {
      await ai?.setConfig(m.id as string, (m as unknown as { value: string }).value);
    }
    if (m.kind === ToHost.AgentToolsAsk) {
      reply({ kind: ToView.AgentTools, tools: await agentTools((m as unknown as { agent: AcpId }).agent, options.agentHome ?? '/nonexistent', appRoot) });
    }
    if (m.kind === ToHost.AiPolicy) {
      ai?.setPolicy((m as unknown as { policy: Policy }).policy);
    }
    if (m.kind === ToHost.AiOpen) {
      ai?.open((m as unknown as { chat: string }).chat, (m as unknown as { request?: string }).request);
    }
    if (m.kind === ToHost.AiRename) {
      ai?.rename((m as unknown as { chat: string }).chat, (m as unknown as { title: string }).title);
    }
    if (m.kind === ToHost.AiDelete) {
      await ai?.remove((m as unknown as { chat: string }).chat);
    }
    if (m.kind === ToHost.AiRetry) {
      await ai?.retry();
    }
    if (m.kind === ToHost.AiCancel) {
      await ai?.cancel();
    }
    if (m.kind === ToHost.AiQueueEdit) {
      ai?.editQueued(m.id as string, (m as unknown as { text: string }).text);
    }
    if (m.kind === ToHost.AiQueueRemove) {
      ai?.removeQueued(m.id as string);
    }
    if (m.kind === ToHost.Picked) {
      picks.get(m.id as number)?.(m.pick ?? null);
    }
    if (m.kind === ToHost.Classes) {
      await reply({ kind: ToView.Classes, view: await classesAt(appRoot, await classes.snapshot(), m.at!) });
    }
    if (m.kind === ToHost.Impact) {
      const ask = (m as unknown as { ask: EditAsk }).ask;
      const found = ask.cls ? classImpactOf(classOf(await classes.snapshot(), ask.cls)) : await impactOf(appRoot, ask, edits.targets, usages);
      await reply({ kind: ToView.Impact, id: m.id as number, impact: found });
    }
    if (m.kind === ToHost.Wiring) {
      const wired = m as unknown as { at: string; instance?: number };
      await reply({ kind: ToView.Wiring, at: wired.at, instance: wired.instance, wiring: await wiringOf(appRoot, wired.at, wired.instance, { set: await breakpointsOf(appRoot), style: textStyleOf(styling) }) });
    }
    if (m.kind === ToHost.Attribute || m.kind === ToHost.Link) {
      const sent = m as unknown as Extract<HostMessage, { kind: ToHost.Attribute | ToHost.Link }>;
      const out = sent.kind === ToHost.Attribute ? await edits.attribute(sent.at, sent.name, sent.value) : await edits.link(sent.at, sent.edit, sent.instance);
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written } : { kind: ToView.Edited, ok: false, reason: out.reason });
    }
    if (m.kind === ToHost.Edit) {
      classes.invalidate();
      const ask = m.ask!;
      const blast = blastOf(ask.cls ? classImpactOf(classOf(await classes.snapshot(), ask.cls)) : await impactOf(appRoot, ask, edits.targets, usages));
      const out = await edits.edit(ask);
      saves.push(out);
      const latest = edits.latest();
      blast && latest !== null && blasts.set(latest, blast);
      ask.prop === 'text' && ask.was !== undefined && ask.value !== undefined && latest !== null && texts.set(latest, { was: ask.was, now: ask.value });
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, change: latest ?? undefined, written: out.written, saved: liveAtOf(m.ask!.at), note: out.note } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    }
    if (m.kind === ToHost.VisualShots) {
      const got = m as unknown as Extract<HostMessage, { kind: ToHost.VisualShots }>;
      await shots.record(got.change, { before: got.before, after: got.after });
      await history();
    }
    if (m.kind === ToHost.VisualGet) {
      const change = (m as unknown as { change: number }).change;
      const shot = await shots.get(change);
      await reply({ kind: ToView.Visual, change, before: shot?.before ?? null, after: shot?.after ?? null });
    }
    if (m.kind === ToHost.ReviewAsk) {
      void reviewing.run((m as unknown as { change: number }).change);
    }
    if (m.kind === ToHost.MotionScan) {
      await reply({ kind: ToView.Motion, model: await edits.motionScan() });
    }
    if (m.kind === ToHost.MotionEdit) {
      const out = await edits.motion((m as unknown as { edit: MotionEdit }).edit);
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written } : { kind: ToView.Edited, ok: false, reason: out.reason });
      await reply({ kind: ToView.Motion, model: await edits.motionScan() });
    }
    if (m.kind === ToHost.MotionAdd) {
      const out = await edits.motionAdd((m as unknown as { at: string }).at);
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written } : { kind: ToView.Edited, ok: false, reason: out.reason });
      await reply({ kind: ToView.Motion, model: await edits.motionScan() });
    }
    if (m.kind === ToHost.ReadProps) {
      const ask = (m as unknown as { ask: ReadAsk }).ask;
      const usage = liveAtOf(ask.usage);
      const out = usage && inside(appRoot, usage.file) ? await readProps(reader(appRoot), { component: ask.component, usage, which: ask.which }) : null;
      await reply({ kind: ToView.UsageProps, component: ask.component, values: out?.ok ? out.values : {}, dynamic: out?.ok ? out.dynamic : [], spread: out?.ok ? out.spread : false });
    }
    const shownVariants = async (ask: ReadAsk) => {
      const usage = liveAtOf(ask.usage);
      const out = usage && inside(appRoot, usage.file) ? await readVariants(reader(appRoot), { component: ask.component, usage, which: ask.which }) : null;
      out?.ok && (await reply({ kind: ToView.Variants, usage: ask.usage, axes: out.axes, editAt: out.editAt, values: out.values, dynamic: out.dynamic, spread: out.spread }));
    };
    const shownMotion = async (at: string) => reply({ kind: ToView.MotionProps, at, framer: await edits.framer(at) });
    if (m.kind === ToHost.ReadVariants) {
      await shownVariants((m as unknown as { ask: ReadAsk }).ask);
    }
    if (m.kind === ToHost.ReadMotion) {
      await shownMotion((m as unknown as { at: string }).at);
    }
    if (m.kind === ToHost.SetMotion) {
      const { at, field, value } = m as unknown as { at: string; field: MotionField; value: string };
      const out = await edits.setMotion(at, field, value);
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: '' } : { kind: ToView.Edited, ok: false, reason: out.reason });
      await shownMotion(at);
    }
    if (m.kind === ToHost.ApplyProps) {
      const { ask, gate } = m as unknown as { ask: ApplyAsk; gate?: Gate };
      const plan = await edits.propsPlan(ask);
      if (gate !== Gate.Apply && plan.ok && plan.cautions.length) {
        await reply({ kind: ToView.PropsPreview, ask, reason: plan.cautions.join('; '), files: diffOf([plan.change, ...plan.others]) });
      } else {
        const out = await edits.applyProps(ask);
        saves.push(out);
        await history();
        await reply(out.ok ? { kind: ToView.Edited, ok: true, written: '', note: out.note } : { kind: ToView.Edited, ok: false, reason: out.reason });
        await shownVariants(ask);
      }
    }
    if (m.kind === ToHost.FontReplace || m.kind === ToHost.FontLoad) {
      const out = m.kind === ToHost.FontReplace ? await edits.replaceFont(m.from!, m.to!, m.google!) : await edits.loadFont(m.family!);
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written, note: out.note } : { kind: ToView.Edited, ok: false, reason: out.reason });
    }
    if (m.kind === ToHost.Structure) {
      const out = await edits.structure(m);
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written, select: out.selected } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    }
    if (m.kind === ToHost.LibraryList) {
      await reply({ kind: ToView.Library, items: entriesOf(catalog) });
    }
    if (m.kind === ToHost.Routes) {
      const routes = await listRoutes(appRoot);
      filesWatching.routesSent(pageRoutes.overlay(routes));
      await reply({ kind: ToView.Routes, routes: pageRoutes.overlay(routes) });
      void pageRoutes.run(routes);
    }
    if (m.kind === ToHost.Components) {
      await reply({ kind: ToView.Components, components: await listComponents(appRoot, async (file) => (await usageIndex(appRoot).usersOf(file)).map((site) => site.file)) });
    }
    if (m.kind === ToHost.LibraryInsert) {
      const ask = insertAskOf(catalog, m.id as string);
      const out = ask.ok ? await edits.library(m.at as string, m.place as AddPlace, ask.item, ask.tokens) : ask;
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: '', select: 'selected' in out ? out.selected : undefined } : { kind: ToView.Edited, ok: false, reason: out.reason });
    }
    if (m.kind === ToHost.StructureMany) {
      const out = await edits.structureMany(m as unknown as ManyAsk);
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written, note: out.note, select: out.selected } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    }
    if (m.kind === ToHost.Copy) {
      copied.push(m.text!);
    }
    if (m.kind === ToHost.IconSearch) {
      const found = await searchIcons(appRoot, fetch, m.query!, null);
      await reply({ kind: ToView.IconResults, id: m.id as number, ...found });
    }
    if (m.kind === ToHost.IconPreviews) {
      await previewIcons(m.names!);
    }
    if (m.kind === ToHost.Comments) {
      await comments.show();
    }
    if (m.kind === ToHost.FlowsShow) {
      await flows.show();
    }
    if (m.kind === ToHost.FlowMapShow) {
      await flowMapHost({ root: () => appRoot, post: async (view) => void reply(view), cacheDir: undefined }).show();
    }
    if (m.kind === ToHost.AgentAnswer) {
      viewAsks.answer(m as never);
    }
    if (m.kind === ToHost.FlowSave) {
      await flows.save(m.flow, m.images);
    }
    if (m.kind === ToHost.ExternalShot) {
      await reply({ kind: ToView.ExternalShot, id: m.id, shot: await shootExternal(m.url, m.viewport) });
    }
    if (m.kind === ToHost.Externals) {
      const fronted = front.active();
      await reply({ kind: ToView.Externals, ...(await externals.sync(m.urls as string[])) });
      if (!fronted && (await front.url())) {
        await showApp();
      }
    }
    if (m.kind === ToHost.ExternalOffersList) {
      await reply({ kind: ToView.ExternalOffers, offers: [] });
    }
    if (m.kind === ToHost.NotesSave) {
      await flows.saveNotes(m.notes);
    }
    if (m.kind === ToHost.LayoutSave) {
      await flows.saveLayout(m.layout);
    }
    if (m.kind === ToHost.CommentAdd) {
      await comments.add(m.draft!, speaker ? { userId: speaker.userId, name: speaker.name } : undefined);
    }
    if (m.kind === ToHost.PageApprove && speaker) {
      const ask = m as unknown as { route: string; file: string; name?: string };
      if (inside(appRoot, ask.file)) {
        await approvals.approve(speaker.userId, guestNameOf(ask.name ?? speaker.name), ask.route, ask.file);
      }
      await showApprovals();
    }
    if (m.kind === ToHost.PageWithdraw && speaker) {
      await approvals.withdraw(speaker.userId, (m as unknown as { route: string }).route);
      await showApprovals();
    }
    if (m.kind === ToHost.Comments) {
      await showApprovals();
    }
    if (m.kind === ToHost.CommentDelete) {
      await comments.remove((m as unknown as { id: string }).id);
    }
    if (m.kind === ToHost.GuestCommentsSet) {
      await ((m as unknown as { on: boolean }).on ? comments.guestsOn() : comments.guestsOff());
    }
    if (m.kind === ToHost.CommentResolve) {
      await comments.resolve(m.id as string, (m as unknown as { as?: ResolveAs }).as);
    }
    if (m.kind === ToHost.AuditPaths) {
      await auditPaths();
    }
    if (m.kind === ToHost.DesignAudit) {
      const audited = await impeccableAudit(appRoot).run(m.scope, m.url);
      await reply({ kind: ToView.DesignFindings, scope: m.scope, ...audited });
    }
    if (m.kind === ToHost.SettingsList && guard) {
      await reply({ kind: ToView.SettingsBackups, snapshots: await guard.list(), unsafe: await settingsUntracked(appRoot) });
    }
    if (m.kind === ToHost.SettingsRestore && guard) {
      await guard.restore(m.id as string);
      await reply({ kind: ToView.SettingsBackups, snapshots: await guard.list(), unsafe: false });
    }
    if (m.kind === ToHost.Undo || m.kind === ToHost.Revert || m.kind === ToHost.Redo) {
      await guard?.before(Reason.Discard, () => undefined);
      const all = m.kind === ToHost.Revert && m.id === null;
      let out = await (m.kind === ToHost.Redo ? edits.redo() : all ? edits.undoKeepingSettings() : edits.undo());
      while (all && out.ok && edits.canUndo()) {
        out = await edits.undoKeepingSettings();
      }
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: '', fromHistory: m.kind !== ToHost.Revert } : { kind: ToView.Edited, ok: false, reason: out.reason });
    }
    if (m.kind === ToHost.SessionApply) {
      notes.push(JSON.stringify(await book?.apply()));
      await history();
    }
    if (m.kind === ToHost.SessionDiscard) {
      await (guard ? guard.before(Reason.Discard, () => edits.discardSession()) : edits.discardSession());
      await history();
    }
    if (m.kind === ToHost.Plugin) {
      await reply({ kind: ToView.Plugin, id: m.id as number, result: await runPlugin(m.ask as unknown as PluginAsk) });
    }
  };
  type Heard = Parameters<typeof hostHandler>[0];
  await page.exposeFunction('toHost', (m: Heard) => hostHandler(m));
  await guestPage?.exposeFunction('toHost', (m: Heard) => hostHandler(m, GUEST));

  await page.goto(`http://${process.env.PANEL_HOST ?? '127.0.0.1'}:${PANEL_PORT}/${visitor ? '?content' : ''}`);
  if (guestPage) {
    await guestPage.goto(`http://${process.env.PANEL_HOST ?? '127.0.0.1'}:${PANEL_PORT}/guest`);
    await guestPage.evaluate((msg) => window.postMessage(msg, '*'), JSON.parse(viewForVisitor(JSON.stringify({ kind: ToView.Account, state: 'signedIn' }), running.url.replace(/\/$/, ''), GUEST, WEB).text!));
  }
  const frame = insideFrame(page, page.locator('[data-testid=app-frame]'));
  if (options.startupSwitch) {
    await page.locator(`[data-testid=${options.startupSwitch}-mode]`).click();
  } else {
    await page.locator(options.phone ? '[data-testid=phone-top]' : '[data-testid=pages-canvas], .overlay').and(page.locator(':visible')).first().waitFor({ timeout: 240_000 });
  }

  let nextPick = 0;
  const CANVAS_FRAME = '[data-testid=pages-canvas] [data-key$="::desktop"] iframe';

  async function pickAt(selector: string): Promise<Pick | null> {
    const paged = (await page.locator(CANVAS_FRAME).count()) > 0;
    const live = paged ? insideFrame(page, page.locator(CANVAS_FRAME)) : frame;
    const target = await live.locator(selector).first().boundingBox();
    const frameBox = await page.locator(paged ? CANVAS_FRAME : '[data-testid=app-frame]').boundingBox();
    const scale = paged ? frameBox!.width / ((await page.locator(CANVAS_FRAME).evaluate((el: HTMLIFrameElement) => el.clientWidth)) || frameBox!.width) : 1;
    const id = ++nextPick;
    const done = new Promise<Pick | null>((resolve) => picks.set(id, resolve));
    await reply({ kind: ToView.Pick, id, x: (target!.x - frameBox!.x) / scale + 4, y: (target!.y - frameBox!.y) / scale + 4 });
    return done;
  }

  const close = async () => {
    closed = true;
    guard?.dispose();
    await runs?.closeAll();
    externals.stop();
    front.stop();
    variantsWatching.dispose();
    proposalsWatching.dispose();
    filesWatching.dispose();
    flowsWatching.dispose();
    await browser.close();
    server.close();
    running.stop();
  };

  const asClient = () => {
    audience = Audience.Client;
  };

  const delegateBridge = () => startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, delegate: { start: (ask) => ai!.delegate(ask) } });
  const peer = async (from: string, to: string, text: string) => ai?.message({ from: aiStored.find((r) => r.slug === from)?.id ?? '', to, text, reply: ReplyTo.Thread });
  const startAs = async (slug: string) => ai?.start(AcpId.OpenCode, { slug, prompt: `You are ${slug}.`, team: '' });
  return { guestPage, swipeTasks, swipeRuns, swipeOffers, swipeOutbox, profileServer, profileStore, signInProfile, applied, talkSent, talkFiles, notes, book, runs, ai, page, frame, reply, edits, variants, pickAt, saves, copied, close, styling, url: running.url, refusals, asClient, swarmBridge, flowBridge, delegateBridge, peer, startAs };
}

export async function pageMenu(page: Page, entry: string) {
  await page.locator('[data-testid=page-more]').click();
  await page.locator(`[data-testid=${entry}]`).click();
}

export type Panel = Awaited<ReturnType<typeof openPanel>>;
export type { Page };
