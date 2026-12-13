export type GithubRemote = { owner: string; repo: string };

const REMOTE = /^(?:(?:https?|ssh):\/\/(?:[^@/]+@)?|git:\/\/|[\w.-]+@)github\.com(?::\d+)?[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/;
const GITHUB = 'https://github.com';

export function githubRemoteOf(url: string): GithubRemote | null {
  const found = REMOTE.exec(url.trim());

  return found ? { owner: found[1], repo: found[2] } : null;
}

const path = (name: string) => name.split('/').map(encodeURIComponent).join('/');

export const compareUrl = ({ owner, repo }: GithubRemote, base: string, branch: string) => `${GITHUB}/${owner}/${repo}/compare/${path(base)}...${path(branch)}?expand=1`;
