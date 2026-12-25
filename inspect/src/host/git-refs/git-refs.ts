import { basename } from 'node:path';
import { RefKind, RefType, safeToken, type RefCard, type RefFact, type RefSee } from '../../git-ref';
import { MISSING, type Runner } from '../git-runner';

export type RefPorts = { root: () => string; git: Runner; gh: Runner; now: () => number };

type Remote = { owner: string; name: string };

type Local = { branches: Set<string>; remotes: Set<string>; trees: Map<string, string>; remote: Remote | null };

type Stamped<T> = { at: number; value: T };

type Person = { login?: string } | null;

type Detail = { number: number; title: string; state: string; author: Person; files?: { path: string }[]; url: string; headRefName?: string; isCrossRepository?: boolean; headRepositoryOwner?: Person };

const LOCAL_TTL_MS = 5_000;
const FOUND_TTL_MS = 60_000;
const MISSED_TTL_MS = 15_000;
const REMOTE_NAME = 'origin';
const REMOTE_URL = /github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/;
const FIELD = '\u001f';
const GRAPHQL = 'query($owner:String!,$name:String!){repository(owner:$owner,name:$name){';
const DETAIL_FIELDS = 'number,title,state,author,files,url,headRefName,isCrossRepository,headRepositoryOwner';
const ISSUE_FIELDS = 'number,title,state,author,url';
const PULL_REFS = 'refs/feega/pr-';
const NO_GH = 'GitHub is not available here.';

const lines = (out: Buffer | string): string[] => out.toString().split('\n').map((line) => line.trim()).filter(Boolean);

const numberOf = (token: string): number => Number(token.slice(1));

const encoded = (name: string): string => name.split('/').map(encodeURIComponent).join('/');

function parsedLocal(branches: string, trees: string, remote: string): Local {
  const names = lines(branches).map((ref) => ({ heads: ref.startsWith('refs/heads/'), name: ref.replace(/^refs\/(?:heads|remotes\/origin)\//, '') }));
  const checked = new Map<string, string>();
  const [, ...others] = trees.split('\n\n').map((block) => block.trim()).filter(Boolean);
  for (const block of others) {
    const path = /^worktree (.+)$/m.exec(block)?.[1];
    path && checked.set(basename(path), path);
  }
  const found = REMOTE_URL.exec(remote.trim());

  return {
    branches: new Set(names.filter((one) => one.heads).map((one) => one.name)),
    remotes: new Set(names.filter((one) => !one.heads && one.name !== 'HEAD').map((one) => one.name)),
    trees: checked,
    remote: found ? { owner: found[1], name: found[2] } : null
  };
}

export function gitRefs({ root: rootOf, git, gh, now }: RefPorts) {
  let local: Stamped<Local> | null = null;
  let at = rootOf();
  const commits = new Map<string, Stamped<boolean>>();
  const numbers = new Map<string, Stamped<RefFact | null>>();

  const root = (): string => {
    const here = rootOf();
    if (here !== at) {
      at = here;
      local = null;
      commits.clear();
      numbers.clear();
    }

    return here;
  };

  const fresh = <T>(entry: Stamped<T> | undefined, ttl: number): entry is Stamped<T> => entry !== undefined && now() - entry.at < ttl;

  async function snapshot(): Promise<Local> {
    if (local && fresh(local, LOCAL_TTL_MS)) {
      return local.value;
    }
    const [branches, trees, remote] = await Promise.all([
      git.run(root(), ['for-each-ref', '--format=%(refname)', 'refs/heads', `refs/remotes/${REMOTE_NAME}`]),
      git.run(root(), ['worktree', 'list', '--porcelain']),
      git.run(root(), ['config', '--get', `remote.${REMOTE_NAME}.url`])
    ]);
    local = { at: now(), value: parsedLocal(branches.out.toString(), trees.out.toString(), remote.code === 0 ? remote.out.toString() : '') };

    return local.value;
  }

  async function checkedCommits(tokens: string[]): Promise<void> {
    const wanted = tokens.filter((token) => !fresh(commits.get(token), FOUND_TTL_MS));
    if (!wanted.length) {
      return;
    }
    const done = await git.run(root(), ['cat-file', '--batch-check'], {}, wanted.map((token) => `${token}^{commit}\n`).join(''));
    const answers = lines(done.out);
    wanted.forEach((token, at) => commits.set(token, { at: now(), value: done.code === 0 && / commit \d+$/.test(answers[at] ?? '') }));
  }

  async function checkedNumbers(tokens: string[], remote: Remote | null): Promise<void> {
    const wanted = tokens.filter((token) => !fresh(numbers.get(token), numbers.get(token)?.value ? FOUND_TTL_MS : MISSED_TTL_MS));
    if (!wanted.length) {
      return;
    }
    const missed = () => wanted.forEach((token) => numbers.set(token, { at: now(), value: null }));
    if (!remote) {
      missed();

      return;
    }
    const aliases = wanted.map((token) => `i${numberOf(token)}:issueOrPullRequest(number:${numberOf(token)}){__typename ... on Issue{title} ... on PullRequest{title}}`);
    const done = await gh.run(root(), ['api', 'graphql', '-f', `query=${GRAPHQL}${aliases.join(' ')}}}`, '-f', `owner=${remote.owner}`, '-f', `name=${remote.name}`]);
    const answer = parsedAnswer(done.code === MISSING ? '' : done.out.toString());
    if (!answer) {
      missed();

      return;
    }
    for (const token of wanted) {
      const one = answer[`i${numberOf(token)}`];
      const type = one?.__typename === 'PullRequest' ? RefType.Pull : one?.__typename === 'Issue' ? RefType.Issue : null;
      numbers.set(token, { at: now(), value: type && one ? { type, title: one.title ?? null } : null });
    }
  }

  const known = (token: string, place: Local): RefFact | null => {
    if (place.branches.has(token) || place.remotes.has(token)) {
      return { type: RefType.Branch, title: null };
    }
    if (place.trees.has(token)) {
      return { type: RefType.Worktree, title: null };
    }

    return null;
  };

  async function lookup(tokens: string[]): Promise<Record<string, RefFact | null>> {
    const valid = [...new Set(tokens)].filter((token) => safeToken(token) !== null);
    const place = await snapshot();
    const hashes = valid.filter((token) => safeToken(token) === RefKind.Commit && known(token, place) === null);
    const counted = valid.filter((token) => safeToken(token) === RefKind.Number);
    await Promise.all([checkedCommits(hashes), checkedNumbers(counted, place.remote)]);

    return Object.fromEntries(
      tokens.map((token) => {
        const kind = safeToken(token);
        const answer = kind === RefKind.Number ? (numbers.get(token)?.value ?? null) : (known(token, place) ?? (kind === RefKind.Commit && commits.get(token)?.value ? { type: RefType.Commit, title: null } : null));

        return [token, kind === null ? null : answer];
      })
    );
  }

  async function pullDetail(token: string, type: RefType): Promise<Detail | null> {
    const view = type === RefType.Pull ? ['pr', 'view', String(numberOf(token)), '--json', DETAIL_FIELDS] : ['issue', 'view', String(numberOf(token)), '--json', ISSUE_FIELDS];
    const done = await gh.run(root(), view);
    try {
      return done.code === 0 ? (JSON.parse(done.out.toString()) as Detail) : null;
    } catch {
      return null;
    }
  }

  async function logOf(cwd: string, rev: string): Promise<{ full: string; author: string; title: string } | null> {
    const done = await git.run(cwd, ['log', '-1', `--format=%H${FIELD}%an${FIELD}%s`, rev, '--']);
    const [full, author, title] = done.out.toString().trim().split(FIELD);

    return done.code === 0 && full ? { full, author, title } : null;
  }

  const tipFiles = async (full: string): Promise<string[]> => lines((await git.run(root(), ['diff-tree', '--no-commit-id', '--name-only', '-r', '--root', full])).out);

  async function localCard(token: string, place: Local, type: RefType): Promise<RefCard | null> {
    const home = type === RefType.Worktree ? place.trees.get(token)! : root();
    const rev = type === RefType.Worktree ? 'HEAD' : place.branches.has(token) || type === RefType.Commit ? token : `${REMOTE_NAME}/${token}`;
    const log = await logOf(home, rev);
    if (!log) {
      return null;
    }
    const remote = place.remote ? `https://github.com/${place.remote.owner}/${place.remote.name}` : null;
    const url = type === RefType.Commit ? remote && `${remote}/commit/${log.full}` : type === RefType.Branch ? remote && `${remote}/tree/${encoded(token)}` : null;
    const files = type === RefType.Worktree ? lines((await git.run(home, ['status', '--porcelain'])).out).map((row) => row.slice(3)) : await tipFiles(log.full);

    return { token, type, title: type === RefType.Commit ? log.title : token, state: null, author: log.author, files, url, fork: null };
  }

  async function card(token: string): Promise<RefCard | null> {
    if (safeToken(token) === null) {
      return null;
    }
    const found = (await lookup([token]))[token];
    if (!found) {
      return null;
    }
    if (found.type !== RefType.Pull && found.type !== RefType.Issue) {
      return localCard(token, await snapshot(), found.type);
    }
    const detail = await pullDetail(token, found.type);
    if (!detail) {
      return null;
    }
    const fork = detail.isCrossRepository ? (detail.headRepositoryOwner?.login ?? 'someone else') : null;

    return { token, type: found.type, title: detail.title, state: detail.state, author: detail.author?.login ?? null, files: (detail.files ?? []).map((file) => file.path), url: detail.url, fork };
  }

  const refused = (token: string, reason: string): RefSee => ({ token, rev: null, path: null, reason });

  async function seePull(token: string, confirmed: boolean, place: Local): Promise<RefSee> {
    const detail = await pullDetail(token, RefType.Pull);
    if (!detail) {
      return refused(token, NO_GH);
    }
    if (detail.isCrossRepository && !confirmed) {
      return refused(token, `This pull request comes from a fork by ${detail.headRepositoryOwner?.login ?? 'someone else'}. Showing it runs its code on your computer.`);
    }
    if (!detail.isCrossRepository && detail.headRefName && place.branches.has(detail.headRefName)) {
      return { token, rev: detail.headRefName, path: null, reason: null };
    }
    const ref = `${PULL_REFS}${numberOf(token)}`;
    const fetched = await git.run(root(), ['fetch', '-q', REMOTE_NAME, `+refs/pull/${numberOf(token)}/head:${ref}`]);

    return fetched.code === 0 ? { token, rev: ref, path: null, reason: null } : refused(token, 'Could not fetch the pull request.');
  }

  async function see(token: string, confirmed: boolean): Promise<RefSee> {
    if (safeToken(token) === null) {
      return refused(token, 'Not a reference.');
    }
    const found = (await lookup([token]))[token];
    const place = await snapshot();
    if (!found || found.type === RefType.Issue) {
      return refused(token, 'Nothing to show.');
    }
    if (found.type === RefType.Pull) {
      return seePull(token, confirmed, place);
    }
    if (found.type === RefType.Worktree) {
      return { token, rev: null, path: place.trees.get(token) ?? root(), reason: null };
    }

    return { token, rev: place.branches.has(token) || found.type === RefType.Commit ? token : `${REMOTE_NAME}/${token}`, path: null, reason: null };
  }

  return { lookup, card, see };
}

type Answer = Record<string, { __typename?: string; title?: string } | null>;

function parsedAnswer(out: string): Answer | null {
  try {
    return (JSON.parse(out) as { data?: { repository?: Answer } }).data?.repository ?? null;
  } catch {
    return null;
  }
}
