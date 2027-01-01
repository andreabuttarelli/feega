import { env } from '$env/dynamic/private';
import { json, type RequestEvent, type RequestHandler } from '@sveltejs/kit';
import { OrgAction } from '$lib/org-roles';
import { GITHUB_SETTINGS_PATH } from '$lib/github-account/status';
import { projectPathOf } from '$lib/projects/paths';
import { openProject, type OpenedProject } from '$lib/server/cloud/project-access';
import { installUrlOf } from '$lib/server/cloud-vm/github';
import { refusalOf } from '$lib/server/cloud-sandbox/edit-gate';
import { sandboxDeps } from '$lib/server/cloud-sandbox/deps';
import { cloudRoute } from '$lib/server/cloud-vm/call';
import { teamInstallationIds } from '$lib/server/github-account/team-live';
import { githubAppIdOf, githubAppRepo } from '$lib/server/mcp/github-repo';
import { ToolRefusal, type Snapshot } from '$lib/server/mcp/ports';
import { BoardsRefusal, Editing, boardFileUrl, type BoardsProject } from '$lib/web-boards/types';
import { isSafeId } from '../../../../packages/boards/src/model';
import { BoardRole } from '../../../../packages/share-protocol/src/board-room';
import { boardFile, frameFiles, listBoards, openBoard } from './boards';
import { editFactsOf, missingContents } from './edit-facts';
import { askedOf, titleOf } from './edit-input';
import { BoardsRefused } from './refused';
import { repoFiles, type RepoFiles } from './repo-files';
import { createBoard, saveBoard, type Saving } from './save';
import { roomTicket } from './room-ticket';
import { shownWork } from './shown-work';
import { sourcesOf } from './sources';
import { mayWrite } from './write-rate';

const NO_CONTENT = 204;
const JSON_TYPE = 'application/json';
const APP_ORIGIN = 'https://oh.feega.app';
const DEFAULT_REF = 'HEAD';
const REPO = /^(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}$)[\w.-]+$/;
const PRIVATE = { 'cache-control': 'private, no-store', vary: 'cookie' };
const FILE_HEADERS = { ...PRIVATE, 'content-security-policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'", 'x-content-type-options': 'nosniff' };

const STATUS: Record<BoardsRefusal, number> = {
  [BoardsRefusal.NoConnection]: 409,
  [BoardsRefusal.NotFound]: 404,
  [BoardsRefusal.TooLarge]: 413,
  [BoardsRefusal.Forbidden]: 403,
  [BoardsRefusal.Invalid]: 422,
  [BoardsRefusal.Owned]: 409,
  [BoardsRefusal.Busy]: 409,
  [BoardsRefusal.TooOften]: 429,
  [BoardsRefusal.Secret]: 422
};

type Opened = { files: RepoFiles; project: OpenedProject['project']; shown: BoardsProject; how: Editing };

type Reading = (opened: Opened, event: RequestEvent) => Promise<Response>;

type Writing = (ask: Saving, event: RequestEvent, body: Record<string, unknown>) => Promise<Response>;

export async function snapshotOf({ orgId, repo, branch }: OpenedProject['project']): Promise<Snapshot> {
  if (!repo || !REPO.test(repo)) {
    throw new BoardsRefused(BoardsRefusal.NoConnection);
  }
  const github = githubAppRepo({
    appId: githubAppIdOf(env),
    privateKey: env.GITHUB_APP_PRIVATE_KEY ?? '',
    installUrl: installUrlOf(env.GITHUB_APP_SLUG ?? ''),
    settingsUrl: `${APP_ORIGIN}${GITHUB_SETTINGS_PATH}`,
    installationsOf: teamInstallationIds
  });

  return github.snapshot({ orgId, repo, branch: branch ?? DEFAULT_REF }).catch((error) => {
    throw error instanceof ToolRefusal ? new BoardsRefused(BoardsRefusal.NoConnection) : error;
  });
}

const editPathOf = ({ repo, branch }: OpenedProject['project']): string | null => (repo ? `${projectPathOf(repo)}${branch ? `?${new URLSearchParams({ ref: branch })}` : ''}` : null);

function refusedAs(error: unknown): Response {
  if (!(error instanceof BoardsRefused)) {
    throw error;
  }

  return json({ error: error.refusal, ...(error.item && { item: error.item }) }, { status: STATUS[error.refusal], headers: PRIVATE });
}

const boardsRoute =
  (reading: Reading): RequestHandler =>
  (event) =>
    cloudRoute(async (call) => {
      const opened = await openProject(call.sessionToken, event.url.searchParams.get('project'), OrgAction.View);
      if (opened instanceof Response) {
        return opened;
      }

      try {
        const branch = await snapshotOf(opened.project);
        const { snapshot, how } = await shownWork(opened.project, branch);
        const shown = { name: opened.project.name, edit: opened.canEdit ? editPathOf(opened.project) : null };

        return await reading({ files: repoFiles(snapshot), project: opened.project, shown, how: opened.canEdit ? how : Editing.Off }, event);
      } catch (error) {
        return refusedAs(error);
      }
    }, OrgAction.View)(event);

const boardsWrite =
  (writing: Writing): RequestHandler =>
  (event) =>
    cloudRoute(async (call, url, body) => {
      if (event.request.headers.get('origin') !== url.origin || !event.request.headers.get('content-type')?.startsWith(JSON_TYPE)) {
        return refusedAs(new BoardsRefused(BoardsRefusal.Forbidden));
      }
      const opened = await openProject(call.sessionToken, url.searchParams.get('project'), OrgAction.Edit);
      if (opened instanceof Response) {
        return opened;
      }
      const unpaid = await refusalOf(opened.supabase, opened.project.orgId, opened.user.id);
      if (unpaid) {
        return unpaid;
      }

      try {
        const { project, user } = opened;
        const deps = sandboxDeps();
        if (!deps || !project.repo) {
          throw new BoardsRefused(BoardsRefusal.NoConnection);
        }
        if (!mayWrite(`${user.id}:${project.id}`, Date.now())) {
          throw new BoardsRefused(BoardsRefusal.TooOften);
        }

        return await writing({ deps, project: { ...project, repo: project.repo }, snapshot: () => snapshotOf(project) }, event, body);
      } catch (error) {
        return refusedAs(error);
      }
    }, OrgAction.View)(event);

export const listRoute = boardsRoute(async ({ files, shown }) => json({ project: shown, boards: await listBoards(files) }, { headers: PRIVATE }));

export const openRoute = boardsRoute(async ({ files, project, shown, how }, { params }) => {
  const board = params.board ?? '';
  const opened = await openBoard(files, board, (item) => boardFileUrl(project.id, board, item));

  const editing = how === Editing.InCloud ? { how } : await editFactsOf(files, opened.board, how);

  return json({ project: shown, ...opened, editing }, { headers: PRIVATE });
});

export const fileRoute = boardsRoute(async ({ files }, { params }) => {
  const { bytes, type } = await boardFile(files, params.board ?? '', params.item ?? '');

  return new Response(new Uint8Array(bytes), { headers: { ...FILE_HEADERS, 'content-type': type } });
});

export const sourceRoute = boardsRoute(async ({ files }, { params }) => json({ files: await sourcesOf(files, await frameFiles(files, params.board ?? '')) }, { headers: PRIVATE }));

export const saveRoute = boardsWrite(async (ask, { params }, body) => {
  const board = params.board ?? '';
  if (!isSafeId(board)) {
    throw new BoardsRefused(BoardsRefusal.NotFound);
  }
  const asked = askedOf(body);
  const { sheet, conflicts, read } = await saveBoard(ask, board, asked);

  return json({ ...sheet, conflicts, contents: await missingContents(sheet, asked, read) }, { headers: PRIVATE });
});

export const roomRoute: RequestHandler = (event) =>
  cloudRoute(async (call, url) => {
    if (event.request.headers.get('origin') !== url.origin) {
      return refusedAs(new BoardsRefused(BoardsRefusal.Forbidden));
    }
    const board = event.params.board ?? '';
    const opened = await openProject(call.sessionToken, url.searchParams.get('project'), OrgAction.View);
    if (opened instanceof Response) {
      return opened;
    }
    if (!isSafeId(board)) {
      return refusedAs(new BoardsRefused(BoardsRefusal.NotFound));
    }

    const { supabase, project, user, canEdit } = opened;
    if (!mayWrite(`room:${user.id}:${project.id}`, Date.now())) {
      return refusedAs(new BoardsRefused(BoardsRefusal.TooOften));
    }
    const mayChange = canEdit && !(await refusalOf(supabase, project.orgId, user.id));
    const person = await call.who?.();
    const seat = { project: project.id, org: project.orgId, board, user: user.id, role: mayChange ? BoardRole.Editor : BoardRole.Viewer, name: person?.name || call.login, avatar: person?.avatar };
    const ticket = await roomTicket(seat, new Date());

    return ticket ? json(ticket, { headers: PRIVATE }) : new Response(null, { status: NO_CONTENT, headers: PRIVATE });
  }, OrgAction.View)(event);

export const createRoute = boardsWrite(async (ask, _event, body) => json({ id: await createBoard(ask, titleOf(body)) }, { headers: PRIVATE }));
