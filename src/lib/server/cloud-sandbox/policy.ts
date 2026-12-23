import type { BrokeredRule, NetworkRules, PathMatch } from './provider';

const ANY_HOST = '*';

export type Brokering = { token: string; repo: string; sha: string; alsoSha?: string | null };

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const BROKERED_PATH: Record<string, (repo: string, sha: string) => PathMatch> = {
  'api.github.com': (repo, sha) => ({ exact: `/repos/${repo}/tarball/${sha}` }),
  'codeload.github.com': (repo) => ({ regex: `^/${escaped(repo)}/legacy\\.tar\\.gz/[0-9a-f]{6,64}$` })
};

export const DENIED_RANGES: readonly string[] = [
  '169.254.0.0/16',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '127.0.0.0/8'
];

function brokered(github: Brokering | null): Record<string, BrokeredRule[]> {
  if (!github) {
    return {};
  }

  const transform = [{ headers: { Authorization: `Bearer ${github.token}` } }];
  const shas = [github.sha, github.alsoSha].filter((sha): sha is string => Boolean(sha));
  const ruleOf = (pathOf: (repo: string, sha: string) => PathMatch): BrokeredRule[] => shas.map((sha) => ({ match: { method: ['GET'], path: pathOf(github.repo, sha) }, transform }));

  return Object.fromEntries(Object.entries(BROKERED_PATH).map(([host, pathOf]) => [host, ruleOf(pathOf)]));
}

export function networkPolicyOf({ github }: { github: Brokering | null }): NetworkRules {
  const allow = { [ANY_HOST]: [], ...brokered(github) };

  return { allow, subnets: { deny: [...DENIED_RANGES] } };
}
