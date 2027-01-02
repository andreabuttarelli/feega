import type { RequestHandler } from '@sveltejs/kit';
import { DIRECT_SYSTEM, type DirectTurn } from '../../../../packages/direct-answer/src';
import { forwardMessages } from '$lib/server/ai-credits/messages-proxy';
import { notOffered, offered, proxyDeps } from '$lib/server/ai-credits/proxy-env';
import { Http, reject } from '$lib/server/cloud/access';
import { MAX_REQUEST_BYTES } from '$lib/server/cloud-chats/picture';
import { refusalOf } from '$lib/server/cloud-sandbox/edit-gate';
import { sandboxDeps } from '$lib/server/cloud-sandbox/deps';
import { billedCaller, type Billed } from '$lib/server/cloud-sandbox/machine-auth-db';
import type { TeamProject } from '$lib/server/cloud/project-access';
import { snapshotOf } from '$lib/server/web-boards/handlers';
import { BOARD_SYSTEM, BOARD_TOOL_DEFS, BoardAccess, runBoardTool, type BoardContext } from './board-tools';
import { readJsonLimited } from './body';
import { pingEvent, runLoop, type LoopPorts } from './loop';
import { resolveModelTurns } from './model-pictures';
import { validTurns } from './turns';

const SSE_HEADERS = { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' };
const FORWARDED_HEADERS = ['anthropic-version', 'anthropic-beta'];
const encoder = new TextEncoder();

type Tools = LoopPorts['tools'];

const noTools: Tools = {
  definitions: [],
  run: async () => ({ content: JSON.stringify({ error: 'This tool does not exist.' }), isError: true, changed: false })
};

async function projectOf(caller: Billed): Promise<TeamProject | null> {
  if (!caller.projectId) {
    return null;
  }
  if (!caller.db) {
    return { id: caller.projectId, orgId: caller.orgId, name: '', repo: null, branch: null, personalOf: null };
  }
  const { data } = await caller.db.from('team_projects').select('*').eq('id', caller.projectId).maybeSingle();
  const row = data as Record<string, unknown> | null;
  if (!row) {
    return { id: caller.projectId, orgId: caller.orgId, name: '', repo: null, branch: null, personalOf: null };
  }

  return {
    id: String(row.id),
    orgId: String(row.org_id ?? caller.orgId),
    name: typeof row.name === 'string' ? row.name : '',
    repo: typeof row.repo === 'string' ? row.repo : null,
    branch: typeof row.branch === 'string' ? row.branch : null,
    personalOf: typeof row.personal_of === 'string' ? row.personal_of : null
  };
}

async function accessOf(caller: Billed, project: TeamProject): Promise<BoardAccess> {
  if (!caller.userId || !caller.db) {
    return BoardAccess.View;
  }
  const refused = await refusalOf(caller.db, project.orgId, caller.userId).catch(() => null);

  return refused ? BoardAccess.View : BoardAccess.Edit;
}

async function toolsFor(caller: Billed): Promise<Tools> {
  const project = await projectOf(caller);
  if (!project) {
    return noTools;
  }
  const context: BoardContext = {
    project,
    userId: caller.userId ?? '',
    access: await accessOf(caller, project),
    deps: sandboxDeps(),
    snapshot: () => snapshotOf(project)
  };

  return { definitions: BOARD_TOOL_DEFS, run: (name, input) => runBoardTool(context, name, input) };
}

export const directRoute: RequestHandler = async ({ request, url }) => {
  if (!offered()) {
    return notOffered();
  }

  const caller = await billedCaller(request);
  if (caller instanceof Response) {
    return caller;
  }

  const read = await readJsonLimited(request, MAX_REQUEST_BYTES);
  if (!read.ok) {
    return reject(read.tooLarge ? 'body_too_large' : 'invalid_turns', read.tooLarge ? Http.TooLarge : Http.BadRequest);
  }
  const turns: DirectTurn[] | null = validTurns(read.body);
  if (!turns) {
    return reject('invalid_turns', Http.BadRequest);
  }

  const resolved = await resolveModelTurns(turns, { projectId: caller.projectId, authorId: caller.userId });
  if (!resolved.ok) {
    const status = resolved.error === 'unreadable' ? Http.ServerError : resolved.error === 'not_offered' ? Http.NotFound : Http.NotFound;

    return reject(resolved.error, status);
  }

  const tools = await toolsFor(caller);
  const deps = proxyDeps(request, url, caller.userId, caller.projectId);
  const stop = new AbortController();
  const onAbort = () => stop.abort();
  if (request.signal.aborted) {
    stop.abort();
  } else {
    request.signal.addEventListener('abort', onAbort, { once: true });
  }

  const headers = new Headers({ 'content-type': 'application/json' });
  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  }

  const send = (body: string, signal: AbortSignal) =>
    forwardMessages(new Request(request.url, { method: 'POST', headers, body, signal }), caller.orgId, deps);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const emit = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          return;
        }
      };
      const done = () => {
        request.signal.removeEventListener('abort', onAbort);
        try {
          controller.close();
        } catch {
          return;
        }
      };
      void runLoop(resolved.turns, {
        send,
        emit,
        ping: () => emit(pingEvent()),
        tools,
        signal: stop.signal,
        system: tools.definitions.length > 0 ? BOARD_SYSTEM : DIRECT_SYSTEM
      }).then(done, done);
    },
    cancel() {
      stop.abort();
    }
  });

  return new Response(stream, { status: 200, headers: SSE_HEADERS });
};
