import type { Files } from '../../../../cli/lib/init';
import { projectName } from '../../../../cli/lib/scaffold/compose';

export enum SaveRefusal {
  NameTaken = 'name-taken',
  NoPermission = 'no-permission',
  NoAccess = 'no-access'
}

type Refused = { ok: false; refusal: SaveRefusal };

export type RepoHost = {
  createRepo: (name: string) => Promise<{ ok: true; repo: string; branch: string } | Refused>;
  startHistory: (start: { repo: string; branch: string; files: Files; message: string }) => Promise<{ ok: true } | Refused>;
};

export type SaveAsk = { name: string; files: Files };

export type Saved = { ok: true; repo: string; branch: string; name: string } | Refused;

const FIRST_COMMIT = 'Initial commit';

export async function saveProject({ host, ask }: { host: RepoHost; ask: SaveAsk }): Promise<Saved> {
  const { slug, title } = projectName(ask.name);
  const made = await host.createRepo(slug);
  if (!made.ok) {
    return made;
  }

  const pushed = await host.startHistory({ repo: made.repo, branch: made.branch, files: ask.files, message: FIRST_COMMIT });
  if (!pushed.ok) {
    return pushed;
  }

  return { ok: true, repo: made.repo, branch: made.branch, name: title };
}
