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

const DESKTOP = readFileSync(new URL('../.github/workflows/desktop-release.yml', import.meta.url), 'utf8');
const VERIFY_SCRIPT = readFileSync(new URL('./verify-release.sh', import.meta.url), 'utf8');
const JOB_TIMEOUT_SECONDS = Number(jobs.get('verify')?.match(/timeout-minutes: (\d+)/)?.[1]) * 60;
const POLL_BUDGET_SECONDS = Number(VERIFY_SCRIPT.match(/^BUDGET_SECONDS=(\d+)/m)?.[1]);
const checkMode = VERIFY_SCRIPT.split('summary "### Release')[1];

describe('no release job waits on a workflow that waits on it', () => {
  it('the desktop waits on extension jobs, not on the whole run', () => {
    const wait = DESKTOP.split('Wait for the extension gates')[1].split('Publish the draft')[0];

    expect(wait).not.toMatch(/--json status/);
    expect(wait).toMatch(/npm openvsx marketplace release/);
    expect(wait).not.toMatch(/\bverify\b/);
  });

  it('the extension verify does not poll the desktop feed', () => {
    expect(checkMode).not.toMatch(/mac_feed/);
    expect(jobs.get('verify')).not.toMatch(/desktop/);
  });

  it('the desktop feed is checked after the desktop publishes, and only warns', () => {
    expect(DESKTOP.indexOf('Publish the draft')).toBeLessThan(DESKTOP.indexOf('verify-release.sh "${GITHUB_REF_NAME#*-v}" desktop-feed'));
    expect(VERIFY_SCRIPT).toMatch(/desktop-feed[\s\S]*?exit 0/);
  });

  it('the polling budget fits inside the verify job timeout', () => {
    expect(POLL_BUDGET_SECONDS).toBeLessThan(JOB_TIMEOUT_SECONDS);
  });
});

describe('a release reaches Cloud', () => {
  const image = jobs.get('cloud-image') ?? '';

  it('moves production only after the image was built and checked', () => {
    const steps = ['scripts/cloud-image/build.ts', 'env update AGENT37_TEMPLATE', 'env update SANDBOX_HOST_PACKAGE', 'project=feega'].map((step) => image.indexOf(step));

    expect(steps).not.toContain(-1);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(image).not.toMatch(/continue-on-error|always\(\)/);
  });

  it('moves production only when the switch says so', () => {
    const steps = image.split(/^(?=      - )/m).filter((step) => /env update AGENT37_TEMPLATE|project=feega/.test(step));

    expect(steps).toHaveLength(2);
    steps.forEach((step) => expect(step).toMatch(/^        if: \$\{\{ vars\.CLOUD_FOLLOWS_RELEASE == 'on' \}\}$/m));
  });
});

describe('the Mac app stays on Electron until the switch is turned', () => {
  const job = (name: string) => DESKTOP.split(`\n  ${name}:\n`)[1].split(/\n  [a-z-]+:\n/)[0];

  it('builds Tauri only when the switch says so', () => {
    expect(job('mac-tauri')).toMatch(/^    if: .*vars\.MAC_SHELL == 'tauri'/m);
    expect(job('build')).toMatch(/vars\.MAC_SHELL == 'tauri' && '\[\{"os":"windows-latest"/);
    expect(job('build')).toMatch(/"name":"mac-arm64"/);
  });

  it('releases each system on its own builds, whatever happened to the others', () => {
    const release = job('release');

    expect(release).toMatch(/^    if: \$\{\{ !cancelled\(\) && \(github/m);
    expect(release).not.toMatch(/needs\.[a-z-]+\.result/);
    expect(release).toMatch(/fail-fast: false/);
    expect(release).toMatch(/pattern: \$\{\{ matrix\.builds \}\}/);
    expect(release.indexOf('Every build of this system is here')).toBeLessThan(release.indexOf('Draft named by the tag'));
  });

  it('publishes one system at a time, so they share one release', () => {
    expect(job('release')).toMatch(/max-parallel: 1/);
  });
});
