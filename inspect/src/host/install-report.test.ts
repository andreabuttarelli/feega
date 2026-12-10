import { describe, expect, it } from 'vitest';
import { elapsedOf, failureReport, installingLine, managerOfArgv, skippedReport } from './install-report';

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
