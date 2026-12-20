import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Os, definitionOf, disclosureOf, install, jobOf, uninstall, type Exec } from './scheduler';

const job = jobOf({ dir: '/work/my app', env: { PATH: '/usr/bin', FEEGA_TELEMETRY: '0', SECRET: 'x' } });

function setup(os: Os) {
  const home = mkdtempSync(join(tmpdir(), 'sched-'));
  const ran: string[] = [];
  const exec: Exec = async (command, args) => void ran.push([command, ...args].join(' '));

  return { deps: { os, home, uid: 501, exec }, home, ran };
}

const filesIn = (home: string): string[] => readdirSync(home, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(join(home, f)).isFile()).sort();

describe('the scheduled job', () => {
  it('runs npx feega wake on the folder and carries only the telemetry opt-out and PATH', () => {
    expect(job.command).toEqual(['npx', 'feega', 'wake', '/work/my app']);
    expect(job.env).toEqual({ PATH: '/usr/bin', FEEGA_TELEMETRY: '0' });
  });
});

describe('generated definitions', () => {
  it('macOS: a LaunchAgent with a calendar interval and a watched path', () => {
    const [plist] = definitionOf[Os.Mac](job, { home: '/h', uid: 501 }).files;

    expect(plist.path).toBe('/h/Library/LaunchAgents/app.feega.wake.plist');
    expect(plist.content).toMatchSnapshot();
  });

  it('Linux: a service and a timer', () => {
    const { files } = definitionOf[Os.Linux](job, { home: '/h', uid: 501 });

    expect(files.map((f) => f.path)).toEqual(['/h/.config/systemd/user/feega-wake.service', '/h/.config/systemd/user/feega-wake.timer']);
    expect(files.map((f) => f.content)).toMatchSnapshot();
  });

  it('Windows: one scheduled task and no file', () => {
    const def = definitionOf[Os.Windows](job, { home: 'C:\\Users\\a', uid: 0 });

    expect(def.files).toEqual([]);
    expect(def.register).toMatchSnapshot();
  });
});

describe.each([Os.Mac, Os.Linux, Os.Windows])('install and uninstall on %s', (os) => {
  it('is idempotent: installing twice leaves the same files', async () => {
    const { deps, home } = setup(os);

    await install(deps, job);
    const once = filesIn(home).map((f) => readFileSync(join(home, f), 'utf8'));
    await install(deps, job);

    expect(filesIn(home).map((f) => readFileSync(join(home, f), 'utf8'))).toEqual(once);
  });

  it('uninstall leaves no file behind, and a second uninstall is fine', async () => {
    const { deps, home } = setup(os);
    await install(deps, job);

    await uninstall(deps, job);
    await uninstall(deps, job);

    expect(filesIn(home)).toEqual([]);
  });

  it('registers with the OS tool on install and removes on uninstall', async () => {
    const { deps, ran } = setup(os);

    await install(deps, job);
    const installed = ran.length;
    await uninstall(deps, job);

    expect(installed).toBeGreaterThan(0);
    expect(ran.length).toBeGreaterThan(installed);
  });
});

describe('the macOS disclosure', () => {
  it('names the background item before anything is installed', () => {
    expect(disclosureOf(Os.Mac)).toMatch(/Background Items/);
    expect(disclosureOf(Os.Linux)).toBeNull();
  });
});
