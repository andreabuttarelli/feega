import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { ChangeRow } from '../../messages';
import { parseAction } from '../../swarm/action';
import { CmdKind, parseStart, type Cmd, type CmdReply } from '../../swarm/command';
import type { ActReply, NextReply } from '../../swarm/mailbox';
import type { AgentLoop } from '../agent-loop/loop-host';
import { loopRoutes } from '../agent-loop/loop-routes';
import type { ScoreAsk } from '../design-audit/score-host';
import { gitRoutes } from '../branches/git-routes';
import { syncRoutes, type SyncHost } from '../branches/sync-routes';
import { deployRoutes } from '../deploy/deploy-routes';
import type { AgentEdit } from '../edit-destination/agent-edit';
import { editRoutes } from '../edit-destination/edit-routes';
import { driftRoutes, type DriftBridge } from '../drift-routes';
import { propRoutes, type PropsBridge } from '../prop-routes';
import { pluginRoutes, type PluginsBridge } from '../plugin-routes';
import type { BranchHost } from '../branches/branch-host';
import { teamRoutes, type TeamState } from './team-routes';
import { groupRoutes, type GroupState } from './group-routes';
import { worktreeRoutes, type WorktreeState } from './worktree-routes';
import { otherProjectRoutes, type OtherProjectsState } from './other-project-routes';
import { delegateRoutes, type DelegateState } from './delegate-routes';
import { memoryRoutes, type MemoryState } from './memory-routes';
import { neverRoutes, type NeverState } from './never-routes';
import { notifyRoutes, type NotifyState } from './notify-routes';
import { inboxRoutes, type InboxState } from './inbox-routes';
import { outboxRoutes, type OutboxState } from './outbox-routes';
import { appsRoutes } from './apps-routes';
import type { AppToolsApi } from '../apps-host';
import { pointRoutes, type PointState } from './point-routes';
import { showRoutes, type ShowState } from './show-routes';
import { canvasRoutes, type CanvasShotState } from './canvas-routes';
import { flowRoutes, type FlowState } from './flow-routes';
import { boardRoutes, type BoardState } from './board-routes';
import { designRoutes, type DesignState } from './design-routes';
import { routineRoutes, type RoutineState } from './routine-routes';

const HOST = '127.0.0.1';
const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;
const TOKEN_BYTES = 24;
const LOCAL = 'local';
const PAGE_ROUTES = new Set(['/screenshot', '/canvas-shot', '/point', '/score']);
export const PAGE_STARTING = 'the page is still starting. Work on the files, then ask again in a few seconds.';
const BAD_ACTION = 'The action is not valid. Use click(ref), type(ref, text), scroll(dy), go(url), note(text, severity) or done(success, summary).';
const BAD_START = 'The personas are not valid. Send a list of at least one persona with a goal, and a device of desktop or phone.';
const NO_SWARM = 'Feega is not running a swarm test. Click Test with agents in the Pages view.';

export type SwarmState = { next: () => Promise<NextReply>; act: (persona: string, action: NonNullable<ReturnType<typeof parseAction>>) => ActReply; command: (cmd: Cmd) => Promise<CmdReply> };

export type BridgeState = { starting?: () => boolean; root?: () => string; selection: () => string | null; where?: () => Record<string, string> | null; changes: () => ChangeRow[]; screenshot: (selection: boolean) => Promise<string | null>; context: () => Promise<string | null>; session?: () => Record<string, unknown>; loop?: AgentLoop; score?: (ask: ScoreAsk) => Promise<Record<string, unknown>>; swarm?: SwarmState; team?: TeamState; group?: GroupState; memory?: MemoryState; neverAgain?: NeverState; notify?: NotifyState; inbox?: InboxState; outbox?: OutboxState; worktree?: WorktreeState; otherProjects?: OtherProjectsState; delegate?: DelegateState; apps?: AppToolsApi; git?: BranchHost; sync?: SyncHost; edit?: AgentEdit; drift?: DriftBridge; props?: PropsBridge; plugins?: PluginsBridge; point?: PointState; show?: ShowState; canvasShot?: CanvasShotState; flows?: FlowState; boards?: BoardState; designs?: DesignState; routines?: RoutineState };

export type Bridge = { host: string; port: number; token: string; close: () => Promise<void> };

const sameToken = (given: string, token: string) => given.length === token.length && timingSafeEqual(Buffer.from(given), Buffer.from(token));

const bearerOf = (request: IncomingMessage) => (request.headers.authorization ?? '').replace(/^Bearer /, '');

async function bodyOf(request: IncomingMessage): Promise<unknown> {
  const parts: Buffer[] = [];
  for await (const part of request) {
    parts.push(part as Buffer);
  }
  const text = Buffer.concat(parts).toString('utf8');
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export async function startBridge(state: BridgeState): Promise<Bridge> {
  const token = randomBytes(TOKEN_BYTES).toString('hex');
  const routes: Record<string, (query: URLSearchParams, body: unknown) => unknown> = {
    '/selection': () => ({ context: state.selection() }),
    '/root': () => ({ root: state.root?.() ?? null }),
    '/where': () => state.where?.() ?? { mode: null },
    '/changes': () => ({ changes: state.changes() }),
    '/screenshot': async (query) => ({ png: await state.screenshot(query.get('selection') === '1') }),
    '/context': async () => ({ context: await state.context() }),
    '/session': () => state.session?.() ?? { mode: LOCAL },
    '/swarm/next': async () => (state.swarm ? state.swarm.next() : { kind: 'no-run', error: NO_SWARM }),
    '/swarm/act': (query) => {
      const action = parseAction(JSON.parse(query.get('action') ?? 'null'));

      return !state.swarm ? { ok: false, error: NO_SWARM } : action ? state.swarm.act(query.get('persona') ?? '', action) : { ok: false, error: BAD_ACTION };
    },
    '/swarm/start': async (query) => {
      const cmd = parseStart(JSON.parse(query.get('personas') ?? 'null'), query.get('pilot'));

      return !state.swarm ? { ok: false, error: NO_SWARM } : cmd ? state.swarm.command(cmd) : { ok: false, error: BAD_START };
    },
    '/swarm/stop': async () => (state.swarm ? state.swarm.command({ kind: CmdKind.Stop }) : { ok: false, error: NO_SWARM }),
    '/swarm/report': async () => (state.swarm ? state.swarm.command({ kind: CmdKind.Report }) : { ok: false, error: NO_SWARM }),
    ...(state.loop ? loopRoutes(state.loop) : {}),
    ...(state.score ? { '/score': (query: URLSearchParams) => state.score!({ route: query.get('route') ?? undefined, chat: query.get('chat') ?? undefined, agent: query.get('agent') ?? undefined }) } : {}),
    ...teamRoutes(state.team),
    ...(state.group ? groupRoutes(state.group) : {}),
    ...(state.memory ? memoryRoutes(state.memory) : {}),
    ...(state.neverAgain ? neverRoutes(state.neverAgain) : {}),
    ...(state.notify ? notifyRoutes(state.notify) : {}),
    ...(state.inbox ? inboxRoutes(state.inbox) : {}),
    ...(state.outbox ? outboxRoutes(state.outbox) : {}),
    ...(state.worktree ? worktreeRoutes(state.worktree) : {}),
    ...(state.otherProjects ? otherProjectRoutes(state.otherProjects) : {}),
    ...(state.delegate ? delegateRoutes(state.delegate) : {}),
    ...(state.apps ? appsRoutes(state.apps) : {}),
    ...(state.git ? gitRoutes(state.git) : {}),
    ...(state.sync ? syncRoutes(state.sync) : {}),
    ...(state.root ? deployRoutes(state.root) : {}),
    ...(state.edit ? editRoutes(state.edit) : {}),
    ...(state.drift ? driftRoutes(state.drift) : {}),
    ...(state.props ? propRoutes(state.props) : {}),
    ...(state.plugins ? pluginRoutes(state.plugins) : {}),
    ...(state.point ? pointRoutes(state.point) : {}),
    ...(state.show ? showRoutes(state.show) : {}),
    ...(state.canvasShot ? canvasRoutes(state.canvasShot) : {}),
    ...(state.flows ? flowRoutes(state.flows) : {}),
    ...(state.boards ? boardRoutes(state.boards) : {}),
    ...(state.designs ? designRoutes(state.designs) : {}),
    ...(state.routines ? routineRoutes(state.routines) : {})
  };

  const server = createServer(async (request, response) => {
    if (!sameToken(bearerOf(request), token)) {
      response.writeHead(HTTP_UNAUTHORIZED).end();
      return;
    }
    const url = new URL(request.url ?? '/', 'http://x');
    const route = routes[url.pathname];
    if (!route) {
      response.writeHead(HTTP_NOT_FOUND).end();
      return;
    }
    try {
      if (PAGE_ROUTES.has(url.pathname) && state.starting?.()) {
        throw new Error(PAGE_STARTING);
      }
      const answer = await route(url.searchParams, await bodyOf(request));
      response.writeHead(HTTP_OK, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
    } catch (error) {
      response.writeHead(HTTP_SERVER_ERROR, { 'content-type': 'application/json' }).end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
    }
  });

  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(0, HOST, resolve));
  const port = (server.address() as { port: number }).port;

  const close = () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });

  return { host: HOST, port, token, close };
}
