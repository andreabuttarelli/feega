import { describe, expect, it } from 'vitest';
import { elapsedOf, failureReport, installingLine, managerOfArgv, missingReport, skippedReport } from './install-report';

describe('the lines shown while dependencies install', () => {
  it('names the package manager and says it happens once', () => {
    expect(installingLine('pnpm')).toBe('Installing dependencies with pnpm (first run only)…');
  });

  it('shows the elapsed time', () => {
    expect(installingLine('npm', 25_000)).toBe('Installing dependencies with npm (first run only)… 25s');
  });

  it.each([
    [900, '0s'],
    [12_400, '12s'],
    [65_000, '1m 05s']
  ])('%i ms is %s', (ms, text) => {
    expect(elapsedOf(ms)).toBe(text);
  });
});

describe('the package manager an install command runs', () => {
  it.each([
    [['pnpm', 'install'], 'pnpm'],
    [['npm', 'install'], 'npm'],
    [['npx', '-y', 'pnpm@10.1.0', 'install'], 'pnpm'],
    [['npx', '-y', 'yarn@1', 'install'], 'yarn'],
    [['npx', '-y', '-p', '@yarnpkg/cli-dist@4.1.0', 'yarn', 'install'], 'yarn'],
    [['npx', '-y', 'bun@1.2.0', 'install'], 'bun']
  ])('%j is %s', (argv, name) => {
    expect(managerOfArgv(argv)).toBe(name);
  });
});

describe('an install that failed', () => {
  const output = ['npm warn deprecated x', '', 'npm error code ERESOLVE', 'npm error Could not resolve dependency', 'npm error peer react@"^18" from lib', 'npm error A complete log of this run can be found in: /x/log'].join('\n');

  it('shows the last meaningful lines and the command to run by hand', () => {
    const report = failureReport(output, ['npm', 'install', '--no-audit'], 'apps/web');

    expect(report).toContain('npm error Could not resolve dependency');
    expect(report).not.toContain('deprecated');
    expect(report).not.toContain('A complete log');
    expect(report).toContain('Run it yourself: cd apps/web && npm install --no-audit');
  });

  it('quotes a folder with spaces', () => {
    expect(failureReport('boom', ['npm', 'install'], '/My Projects/app')).toContain('cd "/My Projects/app" && npm install');
  });

  it('keeps only the last lines of a long output', () => {
    const long = Array.from({ length: 40 }, (_, i) => `line ${i}`).join('\n');

    const report = failureReport(long, ['npm', 'install'], '');

    expect(report).toContain('line 39');
    expect(report).not.toContain('line 10');
    expect(report).toContain('Run it yourself: npm install');
  });
});

describe('an install skipped on purpose', () => {
  it('names the opt-out and the command', () => {
    expect(skippedReport(['pnpm', 'install'], '')).toBe('Dependencies are not installed and installing is turned off (FEEGA_NO_INSTALL or feegaInspect.autoInstall). Run it yourself: pnpm install');
  });
});

describe('an install whose manager cannot be run', () => {
  const PNPM = ['pnpm', 'install', '--reporter=append-only'];

  it('names the manager, why it was chosen, how to get it and what to run', () => {
    const report = failureReport(missingReport(PNPM, 'found pnpm-lock.yaml', 'pnpm'), PNPM, '/repo/web');

    expect(report).toContain('pnpm is not installed and neither corepack nor npx was found');
    expect(report).toContain('chosen because found pnpm-lock.yaml');
    expect(report).toContain('npm install -g pnpm');
    expect(report).toContain('Run it yourself: cd /repo/web && pnpm install --reporter=append-only');
  });

  it('names the pinned manager when it runs through npx', () => {
    expect(missingReport(['npx', '-y', 'pnpm@9.1.0', 'install'], 'package.json packageManager is pnpm@9.1.0', 'npx')).toContain('pnpm cannot run because npx was not found');
  });

  it('says so when the reason is unknown', () => {
    expect(missingReport(PNPM, '', 'pnpm')).not.toContain('chosen because');
  });
});

