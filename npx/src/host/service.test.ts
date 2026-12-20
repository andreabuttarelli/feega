import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Os } from '../../../inspect/src/host/wake/scheduler';
import { installService, serviceOf, uninstallService, type ServiceJob } from './service';

let home: string;
let ran: string[][];

const exec = async (command: string, args: string[]) => void ran.push([command, ...args]);

const JOB: ServiceJob = { command: ['npx', 'feega', 'host', '--root', '/work/web'], env: { PATH: '/usr/bin', FEEGA_TELEMETRY: '0' } };

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'feega-svc-'));
  ran = [];
});

afterEach(() => rmSync(home, { recursive: true, force: true }));

describe('the macOS LaunchAgent', () => {
  it('starts at login, restarts when it dies, and runs the host command', async () => {
    await installService({ os: Os.Mac, home, uid: 501, exec }, JOB);

    const plist = readFileSync(join(home, 'Library', 'LaunchAgents', 'app.feega.host.plist'), 'utf8');
    expect(plist).toContain('<key>RunAtLoad</key>\n  <true/>');
    expect(plist).toContain('<key>KeepAlive</key>\n  <true/>');
    expect(plist).toContain('<string>--root</string>');
    expect(plist).toContain('<key>FEEGA_TELEMETRY</key>');
    expect(ran.at(-1)).toEqual(['launchctl', 'bootstrap', 'gui/501', join(home, 'Library', 'LaunchAgents', 'app.feega.host.plist')]);
  });

  it('removes its file and unloads on uninstall', async () => {
    await installService({ os: Os.Mac, home, uid: 501, exec }, JOB);
    ran = [];

    await uninstallService({ os: Os.Mac, home, uid: 501, exec }, JOB);

    expect(existsSync(join(home, 'Library', 'LaunchAgents', 'app.feega.host.plist'))).toBe(false);
    expect(ran).toEqual([['launchctl', 'bootout', 'gui/501/app.feega.host']]);
  });
});

describe('the systemd user service', () => {
  it('restarts on failure and is enabled for login', async () => {
    await installService({ os: Os.Linux, home, uid: 1000, exec }, JOB);

    const unit = readFileSync(join(home, '.config', 'systemd', 'user', 'feega-host.service'), 'utf8');
    expect(unit).toContain('Restart=always');
    expect(unit).toContain('WantedBy=default.target');
    expect(unit).toContain('ExecStart="npx" "feega" "host" "--root" "/work/web"');
    expect(unit).toContain('Environment="FEEGA_TELEMETRY=0"');
    expect(ran).toContainEqual(['systemctl', '--user', 'enable', '--now', 'feega-host.service']);
  });

  it('disables and deletes the unit on uninstall', async () => {
    await installService({ os: Os.Linux, home, uid: 1000, exec }, JOB);

    await uninstallService({ os: Os.Linux, home, uid: 1000, exec }, JOB);

    expect(existsSync(join(home, '.config', 'systemd', 'user', 'feega-host.service'))).toBe(false);
    expect(ran).toContainEqual(['systemctl', '--user', 'disable', '--now', 'feega-host.service']);
  });
});

describe('serviceOf', () => {
  it('keeps the options the host was started with and the variables it needs', () => {
    const job = serviceOf({ roots: ['/w/a'], name: 'Mac', relay: 'wss://r:8443/host', web: undefined }, { PATH: '/bin', HOME: '/h', SECRET: 'x', FEEGA_TELEMETRY: '0' });

    expect(job.command).toEqual(['npx', 'feega', 'host', '--root', '/w/a', '--name', 'Mac', '--relay', 'wss://r:8443/host']);
    expect(job.env).toEqual({ PATH: '/bin', FEEGA_TELEMETRY: '0' });
  });
});

describe('Windows', () => {
  it('says it is not supported instead of pretending', async () => {
    await expect(installService({ os: Os.Windows, home, uid: 0, exec }, JOB)).rejects.toThrow('macOS and Linux');
  });
});
