import { env } from '$env/dynamic/private';
import { json, type RequestEvent, type RequestHandler } from '@sveltejs/kit';
import { OrgAction } from '$lib/org-roles';
import { GITHUB_SETTINGS_PATH } from '$lib/github-account/status';
import { projectPathOf } from '$lib/projects/paths';
import { openProject, type OpenedProject } from '$lib/server/cloud/project-access';
import { installUrlOf } from '$lib/server/cloud-vm/github';
import { cloudRoute } from '$lib/server/cloud-vm/call';
import { teamInstallationIds } from '$lib/server/github-account/team-live';
import { githubAppIdOf, githubAppRepo } from '$lib/server/mcp/github-repo';
import { ToolRefusal, type Snapshot } from '$lib/server/mcp/ports';
import { BoardsRefusal, boardFileUrl, type BoardsProject } from '$lib/web-boards/types';
import { boardFile, frameFiles, listBoards, openBoard } from './boards';
import { BoardsRefused } from './refused';
import { repoFiles, type RepoFiles } from './repo-files';
import { sourcesOf } from './sources';

const APP_ORIGIN = 'https://oh.feega.app';
const DEFAULT_REF = 'HEAD';
const REPO = /^(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}$)[\w.-]+$/;
const PRIVATE = { 'cache-control': 'private, no-store', vary: 'cookie' };
const FILE_HEADERS = { ...PRIVATE, 'content-security-policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'", 'x-content-type-options': 'nosniff' };

const STATUS: Record<BoardsRefusal, number> = {
  [BoardsRefusal.NoConnection]: 409,
  [BoardsRefusal.NotFound]: 404,
  [BoardsRefusal.TooLarge]: 413
};

type Opened = { files: RepoFiles; project: OpenedProject['project']; shown: BoardsProject };

type Reading = (opened: Opened, event: RequestEvent) => Promise<Response>;

async function snapshotOf({ orgId, repo, branch }: OpenedProject['project']): Promise<Snapshot> {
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

const boardsRoute =
  (reading: Reading): RequestHandler =>
  (event) =>
    cloudRoute(async (call) => {
      const opened = await openProject(call.sessionToken, event.url.searchParams.get('project'), OrgAction.View);
      if (opened instanceof Response) {
        return opened;
      }

      try {
        const files = repoFiles(await snapshotOf(opened.project));
        const shown = { name: opened.project.name, edit: opened.canEdit ? editPathOf(opened.project) : null };

        return await reading({ files, project: opened.project, shown }, event);
      } catch (error) {
        if (error instanceof BoardsRefused) {
          return json({ error: error.refusal }, { status: STATUS[error.refusal], headers: PRIVATE });
        }
        throw error;
      }
    }, OrgAction.View)(event);

export const listRoute = boardsRoute(async ({ files, shown }) => json({ project: shown, boards: await listBoards(files) }, { headers: PRIVATE }));

export const openRoute = boardsRoute(async ({ files, project, shown }, { params }) => {
  const board = params.board ?? '';
  const opened = await openBoard(files, board, (item) => boardFileUrl(project.id, board, item));

  return json({ project: shown, ...opened }, { headers: PRIVATE });
});

export const fileRoute = boardsRoute(async ({ files }, { params }) => {
  const { bytes, type } = await boardFile(files, params.board ?? '', params.item ?? '');

  return new Response(new Uint8Array(bytes), { headers: { ...FILE_HEADERS, 'content-type': type } });
});

export const sourceRoute = boardsRoute(async ({ files }, { params }) => json({ files: await sourcesOf(files, await frameFiles(files, params.board ?? '')) }, { headers: PRIVATE }));
