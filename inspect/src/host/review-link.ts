import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { LinkMode, type ReviewLink } from '../messages';

export { LinkMode, type ReviewLink };

export type Git = (args: string[], cwd: string) => Promise<string>;

export type LiveRoom = { repo: string; ref: string; room: string; cloud?: string };


type Ask = { git: Git; cwd: string; base: string; mode: LinkMode; live: LiveRoom | null };

export const CLOUD_URL_VAR = 'FEEGA_CLOUD_URL';
export const DEFAULT_CLOUD_URL = 'https://oh.feega.app';

const GITHUB_REMOTE = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i;
const NOT_GITHUB = 'origin is not a GitHub repository: Feega Cloud opens GitHub repos only';
const NO_SESSION = 'no live Feega Cloud session here: join one with npx feega connect <code>, or drop --live';

const run = promisify(execFile);

export const repoOf = (remote: string): string | null => remote.trim().match(GITHUB_REMOTE)?.[1] ?? null;

export const execGit: Git = async (args, cwd) => (await run('git', args, { cwd })).stdout;

export const cloudUrlOf = (env: NodeJS.ProcessEnv): string => env[CLOUD_URL_VAR] ?? DEFAULT_CLOUD_URL;

const linkOf = (base: string, params: Record<string, string>) => `${base.replace(/\/$/, '')}/app/cloud/open?${new URLSearchParams(params)}`;

const pushOf = (branch: string) => `git push -u origin ${branch}`;

async function warningOf(git: Git, cwd: string, branch: string): Promise<string | undefined> {
  const counts = await git(['rev-list', '--left-right', '--count', '@{u}...HEAD'], cwd).catch(() => null);
  if (counts === null) {
    return `The branch ${branch} is not on GitHub yet: run ${pushOf(branch)}`;
  }

  const ahead = Number(counts.trim().split(/\s+/)[1]);
  if (!ahead) {
    return undefined;
  }

  return `${ahead} commit${ahead === 1 ? '' : 's'} of ${branch} ${ahead === 1 ? 'is' : 'are'} not on GitHub yet: run ${pushOf(branch)}`;
}

async function branchLink({ git, cwd, base }: Ask): Promise<ReviewLink> {
  const remote = await git(['remote', 'get-url', 'origin'], cwd).catch(() => '');
  const repo = remote.trim().match(GITHUB_REMOTE)?.[1];
  if (!repo) {
    throw new Error(NOT_GITHUB);
  }

  const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd)).trim();
  const warning = await warningOf(git, cwd, branch);
  const url = linkOf(base, { repo, ref: branch });

  return warning ? { url, mode: LinkMode.Branch, warning, push: pushOf(branch) } : { url, mode: LinkMode.Branch };
}

function liveLink({ base, live }: Ask): ReviewLink {
  if (!live) {
    throw new Error(NO_SESSION);
  }

  return { url: linkOf(live.cloud ?? base, { repo: live.repo, ref: live.ref, room: live.room }), mode: LinkMode.Live };
}

const BY_MODE: Record<LinkMode, (ask: Ask) => Promise<ReviewLink> | ReviewLink> = {
  [LinkMode.Branch]: branchLink,
  [LinkMode.Live]: liveLink
};

const CLOUD_MODE = 'cloud';

export function liveOf(info: Record<string, unknown>): LiveRoom | null {
  const { mode, repo, ref, room, cloud } = info;
  if (mode !== CLOUD_MODE || typeof repo !== 'string' || typeof ref !== 'string' || typeof room !== 'string' || !room) {
    return null;
  }

  return typeof cloud === 'string' && cloud ? { repo, ref, room, cloud } : { repo, ref, room };
}

export const reviewLinkOf = async (ask: Ask): Promise<ReviewLink> => BY_MODE[ask.mode](ask);
