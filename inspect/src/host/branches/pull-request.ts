import { BranchOutcome, PullDraft, PullPush, PullRoute, PullStatus, type PullChecks, type PullExisting, type PullForm, type PullView } from '../../messages';
import type { GitRun } from '../git-panel';
import { parseStatus } from '../git-status';
import { BranchAction, pushArgs, warningOf } from './branch-policy';
import { STATUS_ARGS, type Outcome } from './git-branches';
import { compareUrl, githubRemoteOf, type GithubRemote } from './github-remote';

export type PullInput = { repo: string; head: string; base: string; title: string; body: string; draft: PullDraft };

export type PullApi = {
  connected: () => Promise<boolean>;
  open: (input: PullInput) => Promise<{ url: string; number: number }>;
};

type Ports = { run: GitRun; gh?: GitRun; api?: PullApi; openUrl?: (url: string) => unknown };

type Ground = { branch: string; base: string; bases: string[]; remote: GithubRemote; dirty: number };

type Verdict = { view: PullView; ground: Ground | null };

const ORIGIN = 'origin';
const ORIGIN_REFS = `refs/remotes/${ORIGIN}`;
const FALLBACK_BASES = ['main', 'master'];
const FATAL = /^(fatal|error): /;
const PR_FIELDS = 'number,url,state,isDraft,statusCheckRollup';
const GH_SIGNED_IN = 0;
const MAX_URL_BODY = 1500;

const PASSING = new Set(['SUCCESS', 'NEUTRAL', 'SKIPPED']);
const WAITING = new Set(['PENDING', 'EXPECTED', 'QUEUED', 'IN_PROGRESS', 'WAITING', '']);

const reasonOf = (err: string) => (err.split('\n').find((line) => line.trim()) ?? 'Command failed').replace(FATAL, '').trim();

const failed = (text: string, url?: string): Outcome => (url ? { outcome: BranchOutcome.Failed, text, url } : { outcome: BranchOutcome.Failed, text });

const lines = (out: string) => out.split('\n').map((line) => line.trim()).filter(Boolean);

type Rollup = { status?: string; conclusion?: string; state?: string };

const bucketOf = (item: Rollup): keyof PullChecks => {
  const verdict = item.state ?? (item.status === 'COMPLETED' ? item.conclusion : item.status) ?? '';
  if (PASSING.has(verdict)) {
    return 'passing';
  }

  return WAITING.has(verdict) ? 'pending' : 'failing';
};

export const checksOf = (rollup: Rollup[]): PullChecks => {
  const sum: PullChecks = { passing: 0, failing: 0, pending: 0 };
  rollup.forEach((item) => (sum[bucketOf(item)] += 1));

  return sum;
};

const existingOf = (json: string): PullExisting | null => {
  try {
    const [found] = JSON.parse(json) as { number: number; url: string; state: string; isDraft: boolean; statusCheckRollup: Rollup[] | null }[];

    return found ? { number: found.number, url: found.url, state: found.state, draft: found.isDraft, checks: checksOf(found.statusCheckRollup ?? []) } : null;
  } catch {
    return null;
  }
};

const blank = (status: PullStatus, reason: string, extra: Partial<PullView> = {}): PullView => ({ status, reason, branch: null, base: '', bases: [], title: '', body: '', pushed: false, dirty: 0, warning: '', route: PullRoute.Url, existing: null, ...extra });

export function pullRequests({ run, gh, api, openUrl }: Ports) {
  const out = async (args: string[]) => (await run(args)).out.trim();

  const has = async (ref: string) => (await run(['rev-parse', '--verify', '--quiet', ref])).code === 0;

  const count = async (range: string) => Number(await out(['rev-list', '--count', range])) || 0;

  async function defaultBase(): Promise<string | null> {
    const head = await run(['symbolic-ref', '--short', `${ORIGIN_REFS}/HEAD`]);
    if (head.code === 0) {
      return head.out.trim().replace(`${ORIGIN}/`, '');
    }

    for (const name of FALLBACK_BASES) {
      if (await has(`${ORIGIN_REFS}/${name}`)) {
        return name;
      }
    }

    return null;
  }

  async function basesOf(base: string): Promise<string[]> {
    const listed = lines(await out(['for-each-ref', '--format=%(refname:short)', ORIGIN_REFS])).map((name) => name.replace(`${ORIGIN}/`, ''));
    const others = listed.filter((name) => name !== 'HEAD' && name !== base);

    return [base, ...others];
  }

  async function routeOf(): Promise<PullRoute> {
    if (gh && (await gh(['auth', 'status'])).code === GH_SIGNED_IN) {
      return PullRoute.Gh;
    }

    return api && (await api.connected().catch(() => false)) ? PullRoute.Api : PullRoute.Url;
  }

  async function openOne(route: PullRoute, remote: GithubRemote, branch: string): Promise<PullExisting | null> {
    if (!gh || route !== PullRoute.Gh) {
      return null;
    }
    const found = await gh(['pr', 'list', '--repo', `${remote.owner}/${remote.repo}`, '--head', branch, '--state', 'open', '--json', PR_FIELDS, '--limit', '1']);

    return found.code === 0 ? existingOf(found.out) : null;
  }

  async function judge(): Promise<Verdict> {
    const unsupported = (reason: string) => ({ view: blank(PullStatus.Unsupported, reason), ground: null });
    if ((await run(['rev-parse', '--show-prefix'])).code !== 0) {
      return unsupported('This folder is not a git repository.');
    }
    const branch = await out(['branch', '--show-current']);
    if (!branch) {
      return { view: blank(PullStatus.Refused, 'No branch is checked out. Create a branch to open a pull request.'), ground: null };
    }
    const url = await run(['remote', 'get-url', ORIGIN]);
    if (url.code !== 0) {
      return unsupported('This repository has no origin remote. Add one with `git remote add origin <url>`.');
    }
    const remote = githubRemoteOf(url.out);
    if (!remote) {
      return unsupported(`Pull requests from here need a GitHub remote. origin is ${url.out.trim()}.`);
    }
    const base = await defaultBase();
    if (!base) {
      return unsupported('Cannot tell the default branch of origin. Run `git remote set-head origin --auto`.');
    }
    const dirty = parseStatus((await run(STATUS_ARGS)).out).paths.length;
    const refused = (reason: string) => ({ view: blank(PullStatus.Refused, reason, { branch, base }), ground: null });
    if (branch === base) {
      return refused(`You are on ${base}, the default branch. Create a branch to open a pull request.`);
    }

    return { view: blank(PullStatus.Ready, '', { branch, base, dirty }), ground: { branch, base, bases: await basesOf(base), remote, dirty } };
  }

  async function view(): Promise<PullView> {
    const { view: first, ground } = await judge();
    if (!ground) {
      return first;
    }
    const { branch, base, bases, remote, dirty } = ground;
    const range = `${(await has(`${ORIGIN_REFS}/${base}`)) ? ORIGIN_REFS + '/' : ''}${base}`;
    if ((await count(`${range}..HEAD`)) === 0) {
      return blank(PullStatus.Refused, `${branch} has no commits ahead of ${base}. Commit your changes first.`, { branch, base, bases, dirty });
    }
    const pushed = (await has(`${ORIGIN_REFS}/${branch}`)) && (await count(`${ORIGIN_REFS}/${branch}..HEAD`)) === 0;
    const route = await routeOf();
    const existing = pushed ? await openOne(route, remote, branch) : null;
    const [title, body] = await Promise.all([out(['log', '-1', '--format=%s']), out(['log', '--reverse', '--format=%s', `${range}..HEAD`])]);
    const status = existing ? PullStatus.Existing : PullStatus.Ready;

    return { ...blank(status, '', { branch, base, bases, dirty, pushed, route, existing, title }), body: lines(body).map((line) => `- ${line}`).join('\n'), warning: warningOf(BranchAction.PullRequest, dirty) };
  }

  async function push(branch: string): Promise<Outcome | null> {
    const pushed = await run(pushArgs(branch));

    return pushed.code === 0 ? null : failed(reasonOf(pushed.err || pushed.out));
  }

  async function viaGh(remote: GithubRemote, head: string, form: PullForm): Promise<Outcome> {
    const draft = form.draft === PullDraft.Yes ? ['--draft'] : [];
    const made = await gh!(['pr', 'create', '--repo', `${remote.owner}/${remote.repo}`, '--base', form.base, '--head', head, '--title', form.title, '--body', form.body, ...draft]);
    if (made.code !== 0) {
      return failed(reasonOf(made.err || made.out));
    }
    const url = lines(made.out).at(-1) ?? '';

    return { outcome: BranchOutcome.Done, text: `Opened pull request: ${url}`, url };
  }

  async function viaApi(remote: GithubRemote, head: string, form: PullForm): Promise<Outcome> {
    try {
      const made = await api!.open({ repo: `${remote.owner}/${remote.repo}`, head, base: form.base, title: form.title, body: form.body, draft: form.draft });

      return { outcome: BranchOutcome.Done, text: `Opened pull request #${made.number}: ${made.url}`, url: made.url };
    } catch (error) {
      return failed(error instanceof Error ? error.message : 'GitHub refused the pull request.');
    }
  }

  async function viaUrl(remote: GithubRemote, head: string, form: PullForm): Promise<Outcome> {
    const query = new URLSearchParams({ title: form.title, body: form.body.slice(0, MAX_URL_BODY) }).toString().replace(/\+/g, '%20');
    const url = `${compareUrl(remote, form.base, head)}&${query}`;
    await openUrl?.(url);

    return { outcome: BranchOutcome.Done, text: 'Opened GitHub in your browser to finish the pull request.', url };
  }

  const ROUTES: Record<PullRoute, (remote: GithubRemote, head: string, form: PullForm) => Promise<Outcome>> = { [PullRoute.Gh]: viaGh, [PullRoute.Api]: viaApi, [PullRoute.Url]: viaUrl };

  async function create(form: PullForm): Promise<Outcome> {
    const now = await view();
    if (now.status === PullStatus.Existing && now.existing) {
      return failed(`Pull request #${now.existing.number} is already open: ${now.existing.url}`, now.existing.url);
    }
    if (now.status !== PullStatus.Ready || !now.branch) {
      return failed(now.reason);
    }
    const title = form.title.trim();
    if (!title) {
      return failed('Write a title for the pull request.');
    }
    const base = form.base.trim() || now.base;
    if (!(await has(`${ORIGIN_REFS}/${base}`))) {
      return failed(`${ORIGIN} has no branch ${base}.`);
    }
    if (!now.pushed && form.push !== PullPush.Push) {
      return failed(`${now.branch} is not on ${ORIGIN} yet. Push it first, or choose Push and create.`);
    }
    const refused = now.pushed ? null : await push(now.branch);
    if (refused) {
      return refused;
    }
    const remote = githubRemoteOf((await run(['remote', 'get-url', ORIGIN])).out)!;
    const made = await ROUTES[now.route](remote, now.branch, { ...form, title, base });
    const warning = warningOf(BranchAction.PullRequest, now.dirty);

    return made.outcome === BranchOutcome.Done && warning ? { ...made, text: `${made.text} ${warning}` } : made;
  }

  return { view, create };
}

export type PullRequests = ReturnType<typeof pullRequests>;
