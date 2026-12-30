import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer as createHttp } from 'node:http';
import { createServer, type Server } from 'node:net';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { factsOf, usualOf, InstallPhase } from './opening-steps';
import { adapterOf, AcpId } from '../../../../inspect/src/host/ai/acp-agents';
import { OPENS_NO_FILES } from '../../../../packages/share-protocol/src/live';
import { storeFailure, parseFailure, ADAPTER_DIR, BROWSERS_DIR, OpenKind, FilesWait, FILES_MARK_ENV, filesGuard, lockfilesMadeScript, openingProbe, recordScript, usualScript, appHintOf, changesProbe, SHARE_LIVE, Stage, appOf, baseSetupScript, appProbe, bootstrapScript, bunInstall, dropLoopLinks, hostEnv, hostFetchScript, hostInstall, hostUpgradeScript, failureOf, hostScript, hostRestart, chosenAppOf, seedEnv, stageOf, stageProbe, wakeProbe } from './bootstrap';

const BARE_PATH = { PATH: '/usr/bin:/bin' };
const inTmp = (script: string, dir: string) => script.replaceAll('/vercel', dir);
const runAsync = async (script: string, dir: string): Promise<string> => (await promisify(execFile)('bash', ['-c', inTmp(script, dir)])).stdout;

describe('the host package already on the template image', () => {
  const PACK = '/vercel/feega-host-0.9.1-g.tgz';
  const calledAfter = (marker: string): boolean => {
    const dir = mkdtempSync(join(tmpdir(), 'host-marker-'));
    mkdirSync(join(dir, 'feegahost'));
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, 'feegahost', '.package'), `${inTmp(marker, dir)}\n`);
    writeFileSync(join(dir, 'feega-host-0.9.1-g.tgz'), 'tgz');
    writeFileSync(join(dir, 'bin', 'npm'), `#!/bin/sh\ntouch ${join(dir, 'npm-called')}\n`, { mode: 0o755 });
    execFileSync('bash', ['-c', inTmp(hostUpgradeScript(PACK), dir)], { env: { PATH: `${join(dir, 'bin')}:/usr/bin:/bin` } });
    const called = existsSync(join(dir, 'npm-called'));
    rmSync(dir, { recursive: true, force: true });

    return called;
  };

  it('is not installed again when the marker on the image is the package the server asks for', () => {
    expect(calledAfter(PACK)).toBe(false);
  });

  it('is installed when the marker is another package, an old host from npm included', () => {
    expect(calledAfter('feega@0.6.6')).toBe(true);
  });
});

describe('readiness', () => {
  it('means the host is live on the relay: the bootstrap waits for the share-live line, not for the editor port', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });

    expect(script).toContain(`grep -q '${SHARE_LIVE}'`);
    expect(script.indexOf(`grep -q '${SHARE_LIVE}'`)).toBeLessThan(script.indexOf(`echo ${Stage.Ready}`));
    expect(script).not.toContain('curl -sf http://127.0.0.1');
  });

  it('is probed after a wake from the same line in the fresh host log', () => {
    expect(wakeProbe()).toContain(`grep -q '${SHARE_LIVE}'`);
    expect(wakeProbe()).toContain('echo ready');
  });

  describe('the wake probe against a real host log', () => {
    const DEAD_PID = '2147483646';
    const probeOn = async (log: string, pid: string | number = process.pid) => {
      const dir = mkdtempSync(join(tmpdir(), 'wake-'));
      writeFileSync(join(dir, 'feega.log'), log);
      writeFileSync(join(dir, 'feega.pid'), `${pid}\n`);

      return (await runAsync(wakeProbe(), dir)).trim();
    };

    let listener: ReturnType<typeof createHttp>;
    let appUp = '';

    beforeAll(async () => {
      listener = createHttp((_, res) => res.end('ok'));
      await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve));
      appUp = `feega: started the dev server (npm run dev); app on http://127.0.0.1:${(listener.address() as { port: number }).port}/\n`;
    });

    afterAll(() => listener.close());

    it('says ready once the share is live and the app answers', async () => {
      expect(await probeOn(`${appUp}feega: editor ready\nfeega: share live\n`)).toBe('ready');
    });

    it('says ready-no-app when the share is live and the host started no app, never ready', async () => {
      expect(await probeOn('feega: this repository holds 9 apps: choose one\nfeega: editor ready\nfeega: share live\n')).toBe('ready-no-app');
    });

    it('says ready-no-app when the app was started but nothing listens on its port', async () => {
      expect(await probeOn('feega: started the dev server (npm run dev); app on http://127.0.0.1:1/\nfeega: share live\n')).toBe('ready-no-app');
    });

    it('says starting while the log still holds the share line of a host that died with the last session', async () => {
      expect(await probeOn(`${appUp}feega: editor ready\nfeega: share live\n`, DEAD_PID)).toBe('starting');
    });

    it('says starting while neither line is there', async () => {
      expect(await probeOn('feega: starting its dev server\n')).toBe('starting');
    });

    it('reports the share failure as a failed stage with the line', async () => {
      const out = await probeOn('feega: editor ready\nfeega: share failed: the relay refused the connection (410)\n');

      expect(failureOf(out)).toEqual({ stage: 'share', reason: 'feega: share failed: the relay refused the connection (410)' });
    });
  });
});

describe('the stage probe against a real stage file', () => {
  let app: ReturnType<typeof createHttp>;
  let log = '';

  beforeAll(async () => {
    app = createHttp((_, res) => res.end('ok'));
    await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
    log = `feega: started the dev server (npm run dev); app on http://127.0.0.1:${(app.address() as { port: number }).port}/\nfeega: share live\n`;
  });

  afterAll(() => app.close());

  const stageWith = async (stage: string, hostLog: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'stage-'));
    writeFileSync(join(dir, 'feega.log'), hostLog);
    writeFileSync(join(dir, '.feega-stage'), `${stage}\n`);

    return (await runAsync(stageProbe(), dir)).trim();
  };

  it('follows the app after the file said ready-no-app, because the file is written once (production, 23 December 2026)', async () => {
    expect(await stageWith('ready-no-app', log)).toBe('ready');
  });

  it('keeps what the file says while the machine is still installing or failed', async () => {
    expect(await stageWith('installing', log)).toBe('installing');
    expect(await stageWith('failed:install:no space', log)).toBe('failed:install:no space');
  });

  it('says ready-no-app again when the app stops answering', async () => {
    expect(await stageWith('ready', 'feega: started the dev server (npm run dev); app on http://127.0.0.1:1/\nfeega: share live\n')).toBe('ready-no-app');
  });
});

describe('the bootstrap script', () => {
  const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });

  it('fetches the tarball of the resolved commit through the brokered GitHub host, with no token in it', () => {
    expect(script).toContain('https://api.github.com/repos/acme/shop/tarball/abc123');
    expect(script).not.toMatch(/Bearer|ghs_|token/i);
  });

  it('fetches through the ticket route when given an archive, with the ticket as the only secret', () => {
    const archive = { url: 'https://oh.feega.app/api/v1/cloud/sandbox/tarball', ticket: 'tkt_AbC-123_xxxxxxxxxxxxxxxxxxxxxxxx' };
    const ticketed = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9', archive });

    expect(ticketed).toContain('-H "Authorization: Bearer tkt_AbC-123_xxxxxxxxxxxxxxxxxxxxxxxx"');
    expect(ticketed).toContain('"https://oh.feega.app/api/v1/cloud/sandbox/tarball?repo=acme/shop&sha=abc123"');
    expect(ticketed).not.toContain('api.github.com/repos');
    expect(ticketed).not.toMatch(/ghs_|ghu_/);
  });

  it('refuses a ticket or route that is not plain', () => {
    const bad = (archive: { url: string; ticket: string }) => () => bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9', archive });

    expect(bad({ url: 'https://oh.feega.app/t', ticket: 'x"; rm -rf /; "' })).toThrow('not plain');
    expect(bad({ url: 'https://x.test/t"; id; "', ticket: 'abc' })).toThrow('not plain');
  });

  it('inits git with a remote and no credentials, and enables corepack because yarn is not in the image', () => {
    expect(script).toContain('git remote add origin https://github.com/acme/shop.git');
    expect(script).toContain('corepack enable');
  });

  it('installs bun only for a repo that uses it', () => {
    const installs = (files: Record<string, string>) => {
      const dir = mkdtempSync(join(tmpdir(), 'bun-'));
      Object.entries(files).forEach(([name, text]) => writeFileSync(join(dir, name), text));
      const probe = `cd ${dir}\n${bunInstall()}`.replace('npm i -g bun', 'echo INSTALL_BUN');

      return execFileSync('bash', ['-c', probe], { env: BARE_PATH }).toString().includes('INSTALL_BUN');
    };

    expect(installs({ 'bun.lock': '' })).toBe(true);
    expect(installs({ 'bun.lockb': '' })).toBe(true);
    expect(installs({ 'package.json': '{"packageManager":"bun@1.2.0"}' })).toBe(true);
    expect(installs({ 'package.json': '{"name":"x"}', 'package-lock.json': '{}' })).toBe(false);
    expect(installs({ 'package.json': '{"packageManager":"pnpm@9.0.0"}', 'pnpm-lock.yaml': '' })).toBe(false);
    expect(script).toContain(bunInstall());
    expect(script.indexOf(bunInstall())).toBeLessThan(script.indexOf(`echo ${Stage.Starting}`));
  });

  it('marks the stages in the stage file so the status poll can read them', () => {
    expect(script.indexOf(Stage.Installing)).toBeLessThan(script.indexOf(Stage.Starting));
    expect(script).toContain(Stage.Starting);
  });

  it('writes the failure and the last feega line to the stage file when the share never goes live', () => {
    expect(script).toContain("grep -h 'feega:'");
    expect(script.indexOf('failed:$WHY:')).toBeGreaterThan(script.indexOf(`grep -q '${SHARE_LIVE}'`));
    expect(script.indexOf('failed:$WHY:')).toBeLessThan(script.indexOf(`echo ${Stage.Ready}`));
  });

  it('ends on ready-no-app when the share is live and the app is not', () => {
    expect(script).toContain(`echo ${Stage.ReadyNoApp}`);
    expect(script.indexOf('app_state')).toBeGreaterThan(script.indexOf(`grep -q '${SHARE_LIVE}'`));
  });

  it('logs every step to the boot log, so a failure leaves its output behind', () => {
    expect(script).toContain('exec >> /vercel/boot.log 2>&1');
    expect(script.indexOf('exec >>')).toBeLessThan(script.indexOf('npm install --prefix'));
  });

  it('leaves the dependency install to the host, which installs the way local does and diagnoses first', () => {
    expect(script).not.toMatch(/frozen-lockfile|npm ci|pnpm install|yarn install/);
  });

  it('names the step that failed and the last line of the log in the stage file', () => {
    expect(script).toContain('trap \'WHY=$(last_error); stop_host; echo "failed:$STEP:$WHY" > /vercel/.feega-stage\' ERR');
    for (const step of ['host', 'tarball', 'start']) {
      expect(script).toContain(`step ${step}`);
    }
  });

  it('stops waiting for the share as soon as the host process is dead, and reports it as a failed start', () => {
    const wait = script.slice(script.indexOf('for i in'), script.indexOf('echo ready'));

    expect(wait).toContain('kill -0 "$(cat /vercel/feega.pid)"');
    expect(wait).toContain('failed:$WHY:');
    expect(wait).toContain('WHY=start');
    expect(wait).toContain('WHY=share');
  });

  it('is valid bash, because the image runs sh as dash and an ERR trap kills the script there at once', () => {
    expect(() => execFileSync('bash', ['-n', '-c', script])).not.toThrow();
    expect(() => execFileSync('bash', ['-n', '-c', hostScript()])).not.toThrow();
  });

  it('refuses a repo or sha that is not plain, since both end up in a shell', () => {
    expect(() => bootstrapScript({ repo: 'acme/shop; rm -rf /', sha: 'abc', hostPackage: 'feega@1' })).toThrow();
    expect(() => bootstrapScript({ repo: 'acme/shop', sha: 'abc; ls', hostPackage: 'feega@1' })).toThrow();
    expect(() => bootstrapScript({ repo: 'acme/shop', sha: 'abc', hostPackage: 'feega@1 && x' })).toThrow();
  });
});

describe('the host script', () => {
  it('starts the host only when it is not already running, so a resume can run it again', () => {
    const text = hostScript();

    expect(text).toContain('kill -0');
    expect(text).toContain('nohup node');
    expect(text).toContain('--no-open');
  });

  it('keeps the pinned host: the host never updates itself in the sandbox', () => {
    expect(hostScript()).toContain('FEEGA_NO_UPDATE=1');
    expect(hostScript()).toContain(`PLAYWRIGHT_BROWSERS_PATH=${BROWSERS_DIR}`);
  });
});

describe('the app folder', () => {
  it('is named to the host so it opens that app of the repository', () => {
    expect(hostScript('apps/web')).toContain('export FEEGA_APP=apps/web');
  });

  it.each([['feega: opens before the site', 'starting\nearly'], ['', 'starting']])('says whether the editor can be entered before the site: %s', (line, said) => {
    const dir = mkdtempSync(join(tmpdir(), 'early-'));
    writeFileSync(join(dir, 'feega.log'), `feega: editor first\n${line}\n${SHARE_LIVE}\n`);

    expect(execFileSync('bash', ['-c', inTmp(appProbe(), dir)], { encoding: 'utf8' }).trim()).toBe(said);
    rmSync(dir, { recursive: true, force: true });
  });

  it('is remembered in the sandbox, so a wake opens the same app without being told', () => {
    expect(hostScript('apps/web')).toContain('echo apps/web > /vercel/.feega-app');
    expect(hostScript()).toContain('export FEEGA_APP="$(cat /vercel/.feega-app)"');
    expect(hostScript()).toContain('export FEEGA_CHOICE_FILE=/vercel/.feega-app');
    expect(hostScript()).not.toContain('> /vercel/.feega-app');
  });

  it('is read back from the remembered file when none is named', () => {
    const dir = mkdtempSync(join(tmpdir(), 'app-file-'));
    writeFileSync(join(dir, '.feega-app'), 'apps/docs\n');
    const run = (script: string) => execFileSync('bash', ['-c', `${inTmp(script, dir).split('\n').filter((l) => l.includes('FEEGA_APP') || l.includes('feega-app')).join('\n')}\necho "[$FEEGA_APP]"`]).toString().trim();

    expect(run(hostScript())).toBe('[apps/docs]');
  });

  describe('named after the project when the repository holds several apps', () => {
    const appIn = (script: string, make: (dir: string) => void) => {
      const dir = mkdtempSync(join(tmpdir(), 'app-hint-'));
      make(dir);
      const lines = inTmp(script, dir).split('\n').filter((l) => l.includes('FEEGA_APP') || l.includes('feega-app'));

      return execFileSync('bash', ['-c', `cd ${dir}\n${lines.join('\n')}\necho "[$FEEGA_APP]"`]).toString().trim();
    };
    const folder = (name: string) => (dir: string) => {
      mkdirSync(join(dir, name), { recursive: true });
      writeFileSync(join(dir, name, 'package.json'), '{}');
    };

    it('starts the folder that carries the project name, without being asked', () => {
      expect(appIn(hostScript(null, 'landing'), folder('landing'))).toBe('[landing]');
    });

    it('leaves the host to its own choice when no such folder holds an app', () => {
      expect(appIn(hostScript(null, 'landing'), () => undefined)).toBe('[]');
    });

    it('keeps the remembered app over the name', () => {
      const made = (dir: string) => (folder('landing')(dir), writeFileSync(join(dir, '.feega-app'), 'apps/docs\n'));

      expect(appIn(hostScript(null, 'landing'), made)).toBe('[apps/docs]');
    });

    it('keeps an app that was chosen over the name', () => {
      expect(hostScript('apps/web', 'landing')).not.toContain('landing/package.json');
    });

    it('reaches the host from the bootstrap and from a restart', () => {
      expect(bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9', appHint: 'landing' })).toContain('landing/package.json');
      expect(hostRestart(null, 'landing')).toContain('landing/package.json');
    });

    it('is the project name as a plain folder, or nothing', () => {
      expect(appHintOf('Landing')).toBe('landing');
      expect(appHintOf('My Shop')).toBe('my-shop');
      expect(appHintOf('a; ls')).toBeNull();
      expect(appHintOf('')).toBeNull();
    });
  });

  it('can be the repository root itself, which forgets the remembered app and names none', () => {
    const text = hostScript('');

    expect(text).toContain(': > /vercel/.feega-app');
    expect(text).not.toContain('export FEEGA_APP');
    expect(text).toContain('unset FEEGA_APP');
  });

  it('is read from a choice: . is the root, a plain folder is itself, anything else is none', () => {
    expect(chosenAppOf('.')).toBe('');
    expect(chosenAppOf('./apps/web')).toBe('apps/web');
    expect(chosenAppOf('../x')).toBeNull();
    expect(chosenAppOf('')).toBeNull();
  });

  it('is passed through the bootstrap to the host', () => {
    expect(bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9', appDir: 'apps/web' })).toContain('export FEEGA_APP=apps/web');
  });

  it('is refused when it is not a plain folder, since it ends up in a shell', () => {
    for (const bad of ['../etc', 'a; ls', '/abs', 'a b', '$(x)']) {
      expect(() => hostScript(bad)).toThrow();
    }
  });

  it('restarts the host: stops the running one, then starts it on the app', () => {
    const text = hostRestart('apps/docs');

    expect(text.indexOf('kill ')).toBeLessThan(text.indexOf('nohup node'));
    expect(text).toContain('rm -f /vercel/feega.pid');
    expect(text.indexOf('rm -f /vercel/feega.log')).toBeLessThan(text.indexOf('kill '));
    expect(text).toContain('export FEEGA_APP=apps/docs');
    expect(() => execFileSync('bash', ['-n', '-c', text])).not.toThrow();
  });
});

describe('the host environment', () => {
  it('carries the share session, the host token, the project id and the cloud-sandbox host', () => {
    const env = hostEnv({ sid: 'abc123', hostToken: 'tok', url: 'https://oh.feega.app/s/abc123', expiresAt: '2026-12-05T10:00:00Z', project: 'p1' });

    expect(env).toEqual({ FEEGA_SHARE_SID: 'abc123', FEEGA_SHARE_HOST_TOKEN: 'tok', FEEGA_SHARE_URL: 'https://oh.feega.app/s/abc123', FEEGA_SHARE_EXPIRES_AT: '2026-12-05T10:00:00Z', FEEGA_CLOUD_PROJECT: 'p1', FEEGA_MACHINE_CREDENTIAL: '/vercel/.feega-credential', FEEGA_ADAPTER_DIR: '/vercel/feega-adapters', FEEGA_HOST: 'cloud-sandbox' });
  });
});

describe('the stage file', () => {
  it('reads a failure with its stage and the reason', () => {
    expect(stageOf('failed:share:feega: share failed: nope\n')).toBe(Stage.Failed);
    expect(failureOf('failed:share:feega: share failed: nope\n')).toEqual({ stage: 'share', reason: 'feega: share failed: nope' });
    expect(failureOf('failed')).toEqual({ stage: 'bootstrap', reason: '' });
    expect(failureOf('ready')).toBeNull();
  });

  it('is read as a stage, and anything else is unknown', () => {
    expect(stageOf('ready\n')).toBe(Stage.Ready);
    expect(stageOf(' installing ')).toBe(Stage.Installing);
    expect(stageOf('')).toBeNull();
    expect(stageOf('weird')).toBeNull();
  });

  it('reads ready-no-app as its own stage', () => {
    expect(stageOf('ready-no-app\n')).toBe(Stage.ReadyNoApp);
    expect(failureOf('ready-no-app')).toBeNull();
  });
});

describe('the app probe', () => {
  it('is valid bash', () => {
    expect(() => execFileSync('bash', ['-n', '-c', appProbe()])).not.toThrow();
  });

  it('reads the host log for the app it started, and skips the lines that say nothing about a failure', () => {
    expect(appProbe()).toContain('started the dev server');
    expect(appProbe()).toContain('/dev/tcp/127.0.0.1');
    expect(appProbe()).toContain(`-e '${SHARE_LIVE}'`);
  });

  it('reads up, and down with the reason the host gave', () => {
    expect(appOf('up\nanswer:200\n')).toMatchObject({ answer: 200 });
    expect(appOf('up\n')).toEqual({ state: 'up', reason: null, apps: [], env: [], named: [], output: '', answer: null });
    expect(appOf('down:feega: No dev script in package.json (scripts: build).\n')).toEqual({ state: 'down', reason: 'feega: No dev script in package.json (scripts: build).', apps: [], env: [], named: [], output: '', answer: null });
    expect(appOf('starting\nearly\n')).toMatchObject({ state: 'starting', early: true });
    expect(appOf('starting\n')).toEqual({ state: 'starting', reason: null, apps: [], env: [], named: [], output: '', answer: null });
    expect(appOf('down:feega: this repository holds 2 apps: choose one\napps:apps/web:next,apps/docs:astro\n')).toEqual({ state: 'down', reason: 'feega: this repository holds 2 apps: choose one', apps: [{ dir: 'apps/web', framework: 'next' }, { dir: 'apps/docs', framework: 'astro' }], env: [], named: [], output: '', answer: null });
    expect(appOf('')).toBeNull();
    expect(appOf('weird')).toBeNull();
  });
});


describe('the host install', () => {
  const install = (marker: string | null) => {
    const dir = mkdtempSync(join(tmpdir(), 'host-'));
    mkdirSync(`${dir}/feegahost`);
    if (marker !== null) {
      writeFileSync(`${dir}/feegahost/.package`, marker);
    }
    const text = inTmp(hostInstall('feega@0.5.9'), dir);
    const out = execFileSync('bash', ['-c', `npm() { echo NPM_RAN; }\n${text}\ncat ${dir}/feegahost/.package`]).toString();

    return { ran: out.includes('NPM_RAN'), marker: out.trim().split('\n').pop() };
  };

  it('is skipped when the image already holds the pinned host', () => {
    expect(install('feega@0.5.9').ran).toBe(false);
  });

  it('runs when the host is missing or another version, and records the pin', () => {
    expect(install(null)).toEqual({ ran: true, marker: 'feega@0.5.9' });
    expect(install('feega@0.4.0')).toEqual({ ran: true, marker: 'feega@0.5.9' });
  });

  it('runs in the background while the repo downloads, and is awaited before the dev server starts', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });
    const job = script.indexOf('HOST_JOB=$!');

    expect(job).toBeGreaterThan(-1);
    expect(job).toBeLessThan(script.indexOf('curl -fsSL'));
    expect(script.indexOf('\nwait $HOST_JOB')).toBeGreaterThan(script.indexOf('tar xzf'));
    expect(script.indexOf('\nwait $HOST_JOB')).toBeLessThan(script.indexOf(`echo ${Stage.Starting} >`));
  });
});

describe('a repository that holds a symlink into its own folder', () => {
  const repo = () => {
    const dir = mkdtempSync(join(tmpdir(), 'loop-'));
    mkdirSync(join(dir, 'packages/source-map'), { recursive: true });
    mkdirSync(join(dir, 'packages/other'), { recursive: true });
    writeFileSync(join(dir, 'packages/other/index.js'), '');
    symlinkSync('../../packages/source-map', join(dir, 'packages/source-map/source-map'));
    symlinkSync('../..', join(dir, 'packages/other/root'));
    symlinkSync('../other', join(dir, 'packages/source-map/other'));
    symlinkSync('./index.js', join(dir, 'packages/other/alias.js'));

    return dir;
  };

  it('drops the links that point at their own folder or above it, so no watcher can loop, and keeps the rest', () => {
    const dir = repo();

    execFileSync('bash', ['-c', dropLoopLinks(dir)]);

    const kept = (path: string) => existsSync(join(dir, path)) || (() => { try { return lstatSync(join(dir, path)).isSymbolicLink(); } catch { return false; } })();
    expect(kept('packages/source-map/source-map')).toBe(false);
    expect(kept('packages/other/root')).toBe(false);
    expect(kept('packages/source-map/other')).toBe(true);
    expect(kept('packages/other/alias.js')).toBe(true);
    rmSync(dir, { recursive: true, force: true });
  });

  it('runs in the boot script right after the repository is unpacked, before any install', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.9.1' });

    expect(script.indexOf('readlink -f')).toBeGreaterThan(script.indexOf('tar xzf'));
    expect(script.indexOf('readlink -f')).toBeLessThan(script.indexOf('seedEnv') === -1 ? script.indexOf(`echo ${Stage.Starting}`) : script.indexOf('seedEnv'));
  });
});

describe('upgrading the host of a machine that wakes', () => {
  it('installs a pinned version from the registry', () => {
    expect(hostUpgradeScript('feega@0.9.1')).toContain('feega@0.9.1');
  });

  it('accepts a tarball that sits on the machine image, and installs it from there', () => {
    expect(hostUpgradeScript('/vercel/feega-host-0.9.1-b.tgz')).toContain('/vercel/feega-host-0.9.1-b.tgz');
  });

  it('refuses a package name that is not plain', () => {
    expect(() => hostUpgradeScript('feega@1; rm -rf /')).toThrow('not plain');
  });

  it('downloads the exact version into a temp dir, moves it and installs it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'host-fetch-'));
    mkdirSync(join(dir, 'feegahost'));
    mkdirSync(join(dir, 'bin'));
    const pack = '/vercel/feega-host-0.12.0-b.tgz';
    writeFileSync(join(dir, 'bin', 'timeout'), '#!/bin/sh\nshift\nexec "$@"\n', { mode: 0o755 });
    writeFileSync(join(dir, 'bin', 'npm'), [
      '#!/bin/sh',
      'if [ "$1" = "pack" ]; then',
      '  dest=""',
      '  for arg in "$@"; do',
      '    if [ "$prev" = "--pack-destination" ]; then dest="$arg"; fi',
      '    prev="$arg"',
      '  done',
      '  echo "$2" > "$dest/feega-0.12.0.tgz"',
      '  exit 0',
      'fi',
      `touch ${join(dir, 'npm-install-called')}`
    ].join('\n'), { mode: 0o755 });
    const env = { PATH: `${join(dir, 'bin')}:/usr/bin:/bin:${process.env.PATH}` };

    const script = hostFetchScript(pack, '0.12.0');
    expect(script).toContain('timeout 20 npm pack feega@0.12.0 --pack-destination');
    execFileSync('bash', ['-c', inTmp(script, dir)], { env });
    expect(existsSync(join(dir, 'feega-host-0.12.0-b.tgz'))).toBe(true);
    expect(existsSync(join(dir, 'npm-install-called'))).toBe(true);
    expect(readdirSync(dir).filter((name) => name.startsWith('.feega-pack-'))).toEqual([]);
    rmSync(dir, { recursive: true, force: true });
  });

  it('cleans up temp files and skips install when npm pack fails', () => {
    const dir = mkdtempSync(join(tmpdir(), 'host-fetch-fail-'));
    mkdirSync(join(dir, 'feegahost'));
    mkdirSync(join(dir, 'bin'));
    const pack = '/vercel/feega-host-0.12.0.tgz';
    writeFileSync(join(dir, 'bin', 'timeout'), '#!/bin/sh\nshift\nexec "$@"\n', { mode: 0o755 });
    writeFileSync(join(dir, 'bin', 'npm'), [
      '#!/bin/sh',
      'if [ "$1" = "pack" ]; then exit 1; fi',
      `touch ${join(dir, 'npm-install-called')}`
    ].join('\n'), { mode: 0o755 });
    const env = { PATH: `${join(dir, 'bin')}:/usr/bin:/bin:${process.env.PATH}` };

    expect(() => execFileSync('bash', ['-c', inTmp(hostFetchScript(pack, '0.12.0'), dir)], { env })).toThrow();
    expect(existsSync(join(dir, 'feega-host-0.12.0.tgz'))).toBe(false);
    expect(existsSync(join(dir, 'npm-install-called'))).toBe(false);
    expect(readdirSync(dir).filter((name) => name.startsWith('.feega-pack-'))).toEqual([]);
    rmSync(dir, { recursive: true, force: true });
  });

  it('refuses an unsafe tarball path or version in hostFetchScript', () => {
    expect(() => hostFetchScript('/tmp/feega-host-0.12.0.tgz', '0.12.0')).toThrow('not plain');
    expect(() => hostFetchScript('/vercel/feega-host-0.12.0.tgz', '0.12.0;rm')).toThrow('not plain');
  });
});

describe('the base image setup', () => {
  it('bakes the pinned agent adapter in the folder and form the host checks, so the first chat does not install', () => {
    const script = baseSetupScript('feega@0.5.9');
    const { pkg, version, overrides } = adapterOf(AcpId.Feega)!;
    const folder = `${pkg.replace('/', '__')}@${version}${Object.values(overrides ?? {}).map((pin) => `+${pin}`).join('')}`;

    expect(script).toContain(`${ADAPTER_DIR}/${folder}`);
    expect(script).toContain(JSON.stringify({ name: 'feega-adapter', private: true, dependencies: { [pkg]: version }, overrides }));
    expect(script).toContain(`> ${ADAPTER_DIR}/${folder}/.feega-ready`);
    expect(hostEnv({ sid: 's', hostToken: 't', url: 'u', expiresAt: 'e', project: 'p' }).FEEGA_ADAPTER_DIR).toBe(ADAPTER_DIR);
  });

  it('installs what a boot would: corepack, bun and the pinned host with its marker', () => {
    const script = baseSetupScript('feega@0.5.9');

    expect(script).toContain('corepack enable');
    expect(script).toContain('npm i -g bun');
    expect(script).toContain('npm i -g opencode-ai@1.19.6');
    expect(script).toContain(hostInstall('feega@0.5.9'));
    expect(() => execFileSync('bash', ['-n', '-c', script])).not.toThrow();
  });

  it('installs the headless browser a screenshot renders with, pinned, in the folder the host looks in', () => {
    const script = baseSetupScript('feega@0.5.9');

    expect(script).toContain(`PLAYWRIGHT_BROWSERS_PATH=${BROWSERS_DIR}`);
    expect(script).toMatch(/playwright-core@\d+\.\d+\.\d+ install chromium-headless-shell/);
    expect(script).toContain('apt-get install');
    expect(script).toContain('libnss3');
    expect(script).toContain('fontconfig');
  });

  it('installs what node-gyp needs, since a native dependency such as node-pty cannot install without it', () => {
    const script = baseSetupScript('feega@0.5.9');

    for (const tool of ['python3', 'make', 'g++']) {
      expect(script).toMatch(new RegExp(`apt-get install[^\\n]* ${tool.replace('+', '\\+')}( |$)`, 'm'));
    }
  });

  it('leaves no package lists behind, to keep the image small', () => {
    expect(baseSetupScript('feega@0.5.9')).toContain('rm -rf /var/lib/apt/lists/*');
  });

  it('refuses a host that is not an exact version, since the snapshot would freeze whatever latest was that day', () => {
    expect(() => baseSetupScript('feega@latest')).toThrow();
    expect(() => baseSetupScript('/vercel/feega-host.tgz')).toThrow();
    expect(() => baseSetupScript('feega@0.5')).toThrow();
  });
});

describe('bun in the image', () => {
  it('is not installed again when it is already there', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bun-'));
    writeFileSync(join(dir, 'bun.lock'), '');
    const probe = (bin: string) => `cd ${dir}\n${bin}\n${bunInstall()}`.replace('npm i -g bun', 'echo INSTALL_BUN');

    expect(execFileSync('bash', ['-c', probe('bun() { :; }')], { env: BARE_PATH }).toString()).not.toContain('INSTALL_BUN');
    expect(execFileSync('bash', ['-c', probe('')], { env: BARE_PATH }).toString()).toContain('INSTALL_BUN');
  });
});


describe('seeding the environment from the example file', () => {
  const seed = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'env-'));
    mkdirSync(join(dir, 'app'));
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(join(dir, 'app', path, '..'), { recursive: true });
      writeFileSync(join(dir, 'app', path), body);
    }
    execFileSync('bash', ['-c', `set -e\ncd ${dir}/app\n${inTmp(seedEnv(), dir)}`]);

    return { read: (path: string) => readFileSync(join(dir, 'app', path), 'utf8'), has: (path: string) => existsSync(join(dir, 'app', path)), report: () => readFileSync(join(dir, '.feega-env'), 'utf8').trim() };
  };

  it('copies .env.example to .env when there is no .env', () => {
    const out = seed({ '.env.example': 'A=1\nSECRET=\n' });

    expect(out.read('.env')).toBe('A=1\nSECRET=\n');
  });

  it('reports the variables that are still empty', () => {
    expect(seed({ '.env.example': 'A=1\nSECRET=\nTOKEN=""\nNAME=\'\'\n# NOTE=\nB=x # c\n' }).report()).toBe('NAME\nSECRET\nTOKEN');
  });

  it('seeds each app of a monorepo from its own example', () => {
    const out = seed({ 'apps/web/.env.example': 'WEB_KEY=\n', 'apps/docs/.env.sample': 'DOCS_KEY=\n' });

    expect(out.has('apps/web/.env')).toBe(true);
    expect(out.has('apps/docs/.env')).toBe(true);
    expect(out.report()).toBe('DOCS_KEY\nWEB_KEY');
  });

  it('never overwrites a .env or .env.local the repository ships', () => {
    const out = seed({ '.env.example': 'A=\n', '.env': 'REAL=1\n' });

    expect(out.read('.env')).toBe('REAL=1\n');
    expect(seed({ '.env.example': 'A=\n', '.env.local': 'X=1\n' }).has('.env')).toBe(false);
  });

  it('leaves node_modules alone, and a repo with no example reports nothing', () => {
    expect(seed({ 'node_modules/p/.env.example': 'K=\n' }).has('node_modules/p/.env')).toBe(false);
    expect(seed({ 'package.json': '{}' }).report()).toBe('');
  });

  it('runs before the host starts', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });

    expect(script.indexOf(': > /vercel/.feega-env')).toBeGreaterThan(script.indexOf('tar xzf'));
    expect(script.indexOf(': > /vercel/.feega-env')).toBeLessThan(script.indexOf('touch /vercel/.feega-files'));
  });
});

describe('the record a machine keeps of how long it took to open', () => {
  const machine = (log: string, marks: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'open-'));
    writeFileSync(join(dir, 'feega.log'), log);
    writeFileSync(join(dir, '.feega-marks'), marks);

    return dir;
  };

  it('tells what the host has reached, from its log and its marks', async () => {
    const dir = machine('feega: editing /app\nInstalling dependencies with npm (first run only)…\n', 'begin 1000\nfirst 1000\nhost 4000\ninstall 4500\n');

    const facts = factsOf(await runAsync(openingProbe(), dir));

    expect(facts).toEqual({ hostUp: true, install: InstallPhase.Active, siteSettled: false, marks: { begin: 1000, first: 1000, host: 4000, install: 4500 } });
  });

  it('knows the install is done, and the site settled', async () => {
    const dir = machine('feega: editing /app\nInstalling dependencies with npm\nfeega: dependencies installed in 17s\nfeega: site settled\n', 'begin 1000\n');

    const facts = factsOf(await runAsync(openingProbe(), dir));

    expect(facts).toMatchObject({ hostUp: true, install: InstallPhase.Done, siteSettled: true });
  });

  it('reads nothing from a machine with no log yet', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'open-'));

    expect(factsOf(await runAsync(openingProbe(), dir))).toEqual({ hostUp: false, install: InstallPhase.None, siteSettled: false, marks: {} });
  });

  it('keeps the time each step took once the site settled, for the next open to show', async () => {
    const dir = machine('feega: editing /app\nfeega: site settled\n', 'begin 1000\nfirst 1000\nhost 7000\ninstall 7100\ninstalled 24100\nsite 28100\n');

    await runAsync(usualScript(OpenKind.First), dir);

    const kept = await runAsync(openingProbe(), dir);
    expect(usualOf(kept)).toEqual({ files: 6000, installing: 17_000, starting: 4000 });

    writeFileSync(join(dir, '.feega-marks'), 'begin 1\nreopen 1\n');
    expect(usualOf(await runAsync(openingProbe(), dir))).toEqual({ files: null, installing: null, starting: null });
  });

  it('keeps only the last five opens of a kind', async () => {
    const dir = machine('feega: site settled\n', 'begin 1000\nhost 2000\nsite 3000\n');

    for (let at = 0; at < 7; at++) {
      await runAsync(usualScript(OpenKind.Reopen), dir);
    }

    expect(readFileSync(join(dir, '.feega-usual-reopen'), 'utf8').trim().split('\n')).toHaveLength(5);
  });

  it('does not keep an open that never settled', async () => {
    const dir = machine('feega: editing /app\n', 'begin 1000\nhost 2000\n');

    await runAsync(recordScript(OpenKind.First), dir);

    expect(existsSync(join(dir, '.feega-usual-first'))).toBe(false);
  });

  it('has the host write its marks to the file the probe reads', () => {
    expect(hostScript()).toContain('FEEGA_MARKS_FILE=/vercel/.feega-marks');
    expect(hostScript()).toContain('FEEGA_REJOIN_KEY_FILE=/vercel/.feega-rejoin');
  });
});

describe('a lockfile the install rewrites after the editor is live', () => {
  const machine = (log: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'lock-'));
    mkdirSync(join(dir, 'app'), { recursive: true });
    writeFileSync(join(dir, 'feega.log'), log);
    writeFileSync(join(dir, '.feega-baseline'), '');
    writeFileSync(join(dir, '.feega-machine-made'), '');
    execFileSync('git', ['init', '-q'], { cwd: join(dir, 'app') });

    return dir;
  };
  const made = (dir: string) => readFileSync(join(dir, '.feega-machine-made'), 'utf8');

  it('is counted as the machine own work once the site settled, and the person edits are not', async () => {
    const dir = machine('feega: editor first\nfeega: site settled\nfeega: share live\n');
    execFileSync('sleep', ['1']);
    writeFileSync(join(dir, 'app', 'package-lock.json'), '{}');
    writeFileSync(join(dir, 'app', 'index.html'), 'mine');

    await runAsync(lockfilesMadeScript(), dir);

    expect(made(dir)).toContain(' package-lock.json');
    expect(made(dir)).not.toContain('index.html');
  });

  it('does nothing for a host that does not start the editor first', async () => {
    const dir = machine('feega: share live\n');
    execFileSync('sleep', ['1']);
    writeFileSync(join(dir, 'app', 'package-lock.json'), '{}');

    await runAsync(lockfilesMadeScript(), dir);

    expect(made(dir)).toBe('');
  });
});

describe('the app probe against a real host log', () => {
  const probeOn = (log: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'app-'));
    writeFileSync(join(dir, 'feega.log'), log);

    return execFileSync('bash', ['-c', inTmp(appProbe(), dir)]).toString();
  };

  it('says the apps to choose from, and does not take that line for the reason', () => {
    const out = probeOn('feega: this repository holds 2 apps: choose one\nfeega: apps: apps/web:next,apps/docs:astro\nfeega: share live\n');

    expect(appOf(out)).toEqual({ state: 'down', reason: 'feega: this repository holds 2 apps: choose one', apps: [{ dir: 'apps/web', framework: 'next' }, { dir: 'apps/docs', framework: 'astro' }], env: [], named: [], output: '', answer: null });
  });

  it('says the site is starting while the editor is already live and the host has not settled the site', () => {
    const out = probeOn('feega: editor first\nfeega: starting its dev server…\nfeega: share live\n');

    expect(appOf(out)).toMatchObject({ state: 'starting' });
  });

  it('reports the site as down once the host settled it with a refusal', () => {
    const out = probeOn('feega: editor first\nfeega: No dev script\nfeega: site settled\nfeega: share live\n');

    expect(appOf(out)).toMatchObject({ state: 'down', reason: 'feega: No dev script' });
  });

  it('keeps reading a host that has no editor first line the way it always did', () => {
    const out = probeOn('feega: No dev script\nfeega: share live\n');

    expect(appOf(out)).toMatchObject({ state: 'down', reason: 'feega: No dev script' });
  });

  it('lists the variables left empty, for the page to say', () => {
    const dir = mkdtempSync(join(tmpdir(), 'app-'));
    writeFileSync(join(dir, 'feega.log'), 'feega: No dev script\nfeega: share live\n');
    writeFileSync(join(dir, '.feega-env'), 'AUTH_SECRET\nSTRIPE_KEY\n');
    const out = execFileSync('bash', ['-c', inTmp(appProbe(), dir)]).toString();

    expect(appOf(out)).toMatchObject({ state: 'down', env: ['AUTH_SECRET', 'STRIPE_KEY'], named: [], output: '', answer: null });
  });

  describe('with the app answering', () => {
    let app: ReturnType<typeof createHttp>;
    let broken: ReturnType<typeof createHttp>;
    let log = '';
    let brokenLog = '';

    const logOf = (server: ReturnType<typeof createHttp>) => `feega: started the dev server (npm run dev); app on http://127.0.0.1:${(server.address() as { port: number }).port}/\nfeega: share live\n`;

    beforeAll(async () => {
      app = createHttp((_, res) => res.end('ok'));
      broken = createHttp((_, res) => {
        res.statusCode = 500;
        res.end('Error: RESEND_API_KEY is required');
      });
      await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
      await new Promise<void>((resolve) => broken.listen(0, '127.0.0.1', resolve));
      log = logOf(app);
      brokenLog = logOf(broken);
    });

    afterAll(() => {
      app.close();
      broken.close();
    });

    const upWith = async (names: string, extra = '', base = log) => {
      const dir = mkdtempSync(join(tmpdir(), 'app-'));
      writeFileSync(join(dir, 'feega.log'), base + extra);
      writeFileSync(join(dir, '.feega-env'), names);

      return appOf(await runAsync(appProbe(), dir));
    };

    it('still lists the variables left empty, the site is up and broken', async () => {
      expect(await upWith('AUTH_SECRET\nSTRIPE_KEY\n')).toEqual({ state: 'up', reason: null, apps: [], env: ['AUTH_SECRET', 'STRIPE_KEY'], named: [], output: '', answer: 200 });
    });

    it('lists first the variables the app names in its own output', async () => {
      expect((await upWith('AUTH_SECRET\nPUBLIC_SUPABASE_ANON_KEY\nSTRIPE_KEY\n', 'feega: app: PUBLIC_SUPABASE_ANON_KEY non configurata\n'))?.env).toEqual(['PUBLIC_SUPABASE_ANON_KEY', 'AUTH_SECRET', 'STRIPE_KEY']);
    });

    it('says what the app answers, so empty keys that stop nothing are told from a site that is broken', async () => {
      expect((await upWith('RESEND_API_KEY\n', 'feega: app: RESEND_API_KEY is not set\n'))?.answer).toBe(200);
      expect((await upWith('RESEND_API_KEY\n', '', brokenLog))?.answer).toBe(500);
    });

    it('reports nothing when no variable was left empty', async () => {
      expect(await upWith('')).toEqual({ state: 'up', reason: null, apps: [], env: [], named: [], output: '', answer: 200 });
    });
  });

  it('says starting while the host has not shared yet, as after a restart on another app', () => {
    expect(appOf(probeOn('feega: editing /vercel/app\nfeega: starting its dev server\n'))).toEqual({ state: 'starting', reason: null, apps: [], env: [], named: [], output: '', answer: null });
  });
});

describe('the unsaved changes probe against a real folder', () => {
  const BEFORE = new Date('2026-01-01T00:00:00Z');
  const AFTER = new Date('2026-01-02T00:00:00Z');

  const world = () => {
    const dir = mkdtempSync(join(tmpdir(), 'changes-'));
    mkdirSync(join(dir, 'app', 'src'), { recursive: true });
    mkdirSync(join(dir, 'app', 'node_modules', 'x'), { recursive: true });
    writeFileSync(join(dir, '.feega-baseline'), '');
    utimesSync(join(dir, '.feega-baseline'), AFTER, AFTER);
    writeFileSync(join(dir, '.feega-files'), '');

    return dir;
  };

  const count = (dir: string) => Number(execFileSync('bash', ['-c', inTmp(changesProbe(), dir)]).toString().trim());
  const write = (path: string, when: Date) => {
    writeFileSync(path, 'x');
    utimesSync(path, when, when);
  };

  it('is zero when nothing was touched since the baseline', () => {
    const dir = world();
    write(join(dir, 'app', 'src', 'a.ts'), BEFORE);

    expect(count(dir)).toBe(0);
  });

  it('counts a file written after the baseline', () => {
    const dir = world();
    write(join(dir, 'app', 'src', 'a.ts'), AFTER);
    write(join(dir, 'app', 'src', 'b.ts'), new Date(AFTER.getTime() + 1000));

    expect(count(dir)).toBe(1);
  });

  it('ignores generated folders such as node_modules', () => {
    const dir = world();
    write(join(dir, 'app', 'node_modules', 'x', 'i.js'), new Date(AFTER.getTime() + 1000));

    expect(count(dir)).toBe(0);
  });

  it('is zero while the files are not fetched: there is no work yet', () => {
    const dir = world();
    rmSync(join(dir, '.feega-baseline'));
    rmSync(join(dir, '.feega-files'));

    expect(count(dir)).toBe(0);
  });

  it('cannot tell without a baseline, so it protects the work', () => {
    const dir = world();
    rmSync(join(dir, '.feega-baseline'));

    expect(count(dir)).toBe(1);
  });

  it('is written once the install is done, right before the host starts', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });

    expect(script.indexOf('touch /vercel/.feega-baseline')).toBeGreaterThan(script.indexOf('corepack enable'));
    expect(script.indexOf('touch /vercel/.feega-baseline')).toBeLessThan(script.indexOf('touch /vercel/.feega-files'));
  });

  it('records what the start changed by itself once the app is up, so it is not counted as the person\'s work', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });

    expect(script.indexOf('.feega-machine-made')).toBeGreaterThan(script.indexOf('nohup node'));
  });
});

describe('the reason of a failed start, as the row keeps it', () => {
  const COLUMN_LIMIT = Number(/failed_stage text check \(char_length\(failed_stage\) <= (\d+)\)/.exec(readFileSync('supabase/migrations/20261205120000_cloud_sandboxes.sql', 'utf8'))![1]);

  it('always fits the column, and still names the step', () => {
    const stored = storeFailure({ stage: 'start', reason: `feega: ${'Cannot find module '.repeat(20)}` });

    expect(stored.length).toBeLessThanOrEqual(COLUMN_LIMIT);
    expect(parseFailure(stored)).toMatchObject({ stage: 'start', reason: expect.stringContaining('Cannot find module') });
  });
});

describe('opening the editor before the files arrive', () => {
  it('starts the host before fetching, writes the marker after restore, and stops the host on error', () => {
    const restore = { link: 'https://storage.test/copy.tgz', old: null };
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.9.1', restore });
    const earlyHost = script.indexOf(`export ${FILES_MARK_ENV}=/vercel/.feega-files`);
    const fetchAt = script.indexOf('curl -fsSL -o /vercel/repo.tgz');
    const restoreAt = script.indexOf('step restore');
    const markerAt = script.indexOf('touch /vercel/.feega-files');
    const startAt = script.indexOf('step start');

    expect(earlyHost).toBeGreaterThan(-1);
    expect(earlyHost).toBeLessThan(fetchAt);
    expect(script.indexOf('corepack enable')).toBeLessThan(markerAt);
    expect(restoreAt).toBeLessThan(markerAt);
    expect(markerAt).toBeLessThan(startAt);
    expect(script).toContain('stop_host; echo "failed:');
    expect(script).toContain(`( ${hostScript()} )`);
    expect(hostRestart('apps/web')).not.toContain(FILES_MARK_ENV);
  });

  it('starts the early host outside the app folder while waiting for the marker', () => {
    const text = hostScript(null, null, FilesWait.Mark);

    expect(text).toContain('cd /vercel/feegahost');
    expect(text).toContain(`export ${FILES_MARK_ENV}=/vercel/.feega-files`);
    expect(hostScript()).toContain('cd /vercel/app');
  });

  it('keeps filesGuard closed when only the early share is live without files', () => {
    const guardOn = (setup: (dir: string) => void): boolean => {
      const dir = mkdtempSync(join(tmpdir(), 'guard-'));
      setup(dir);
      const out = execFileSync('bash', ['-c', `${inTmp(filesGuard(), dir)} && echo YES || echo NO`], { encoding: 'utf8' }).trim();
      rmSync(dir, { recursive: true, force: true });

      return out === 'YES';
    };

    expect(guardOn((dir) => writeFileSync(join(dir, 'feega.log'), `${OPENS_NO_FILES}\n${SHARE_LIVE}\n`))).toBe(false);
    expect(guardOn((dir) => (writeFileSync(join(dir, 'feega.log'), `${OPENS_NO_FILES}\n${SHARE_LIVE}\n`), writeFileSync(join(dir, '.feega-files'), '')))).toBe(true);
    expect(guardOn((dir) => writeFileSync(join(dir, 'feega.log'), `${SHARE_LIVE}\n`))).toBe(true);
    expect(guardOn((dir) => writeFileSync(join(dir, 'boot.log'), 'boot: start\n'))).toBe(true);
  });

  it('does not say the editor can be entered once its host has died', () => {
    const dir = mkdtempSync(join(tmpdir(), 'probe-dead-'));
    const gone = spawnSync('true').pid;
    writeFileSync(join(dir, 'feega.log'), `${OPENS_NO_FILES}\n${SHARE_LIVE}\n`);
    writeFileSync(join(dir, 'feega.pid'), String(gone));

    expect(execFileSync('bash', ['-c', inTmp(appProbe(), dir)], { encoding: 'utf8' }).trim()).toBe('starting');
    rmSync(dir, { recursive: true, force: true });
  });

  it('reports starting and early in appProbe when the host opens before the files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'probe-files-'));
    writeFileSync(join(dir, 'feega.log'), `${OPENS_NO_FILES}\n${SHARE_LIVE}\n`);

    expect(execFileSync('bash', ['-c', inTmp(appProbe(), dir)], { encoding: 'utf8' }).trim()).toBe('starting\nearly');
    rmSync(dir, { recursive: true, force: true });
  });
});
