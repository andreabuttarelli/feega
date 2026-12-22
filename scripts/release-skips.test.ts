import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const WORKFLOW = new URL('../.github/workflows/vscode-release.yml', import.meta.url);
const SKIPPABLE = ['test', 'mac-probe', 'mac-pick', 'dictation'];

const jobs = new Map(
  readFileSync(WORKFLOW, 'utf8')
    .split(/^jobs:\n/m)[1]
    .split(/^(?=  [a-z][a-z0-9-]*:\n)/m)
    .map((block) => [block.trim().split(':')[0], block] as const)
);

const needsOf = (block: string) => (block.match(/^    needs: \[?([^\]\n]+)\]?$/m)?.[1] ?? '').split(',').map((name) => name.trim()).filter(Boolean);

const reachesSkippable = (name: string): boolean => needsOf(jobs.get(name) ?? '').some((need) => SKIPPABLE.includes(need) || reachesSkippable(need));

describe('a skipped job does not skip the release', () => {
  const downstream = [...jobs.keys()].filter((name) => !SKIPPABLE.includes(name) && reachesSkippable(name));

  it('covers the jobs that publish', () => {
    expect(downstream).toEqual(expect.arrayContaining(['build', 'e2e', 'marketplace', 'openvsx', 'npm', 'release', 'verify']));
  });

  it.each(downstream)('%s runs on the results it needs, not on the default', (name) => {
    expect(jobs.get(name)).toMatch(/^    if: \$\{\{ !cancelled\(\) && /m);
  });
});
