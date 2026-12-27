import { describe, expect, it } from 'vitest';
import { pathFromShellOutput, readLoginPath, runShell } from './login-path';

describe('login path', () => {
  it('takes the last line of shell output as the PATH', () => {
    expect(pathFromShellOutput('Last login: x\nwelcome\n/usr/local/bin:/usr/bin\n')).toBe('/usr/local/bin:/usr/bin');
  });

  it('keeps a PATH with a space in a folder name', () => {
    const path = '/Applications/Visual Studio Code.app/Contents/Resources/app/bin:/opt/mise/node/bin:/usr/bin';

    expect(pathFromShellOutput(`welcome\n${path}\n`)).toBe(path);
  });

  it('takes no greeting that names a folder for a PATH', () => {
    expect(pathFromShellOutput('see /etc/motd: hello\n')).toBeNull();
  });

  it('ignores output that is not a path list', () => {
    expect(pathFromShellOutput('oh no\n')).toBeNull();
    expect(pathFromShellOutput('')).toBeNull();
  });

  it('asks the user shell once and merges its PATH', async () => {
    const asked: string[][] = [];
    const env = { SHELL: '/bin/zsh', PATH: '/usr/bin' } as NodeJS.ProcessEnv;
    await readLoginPath({ platform: 'darwin', env, run: async (shell, args) => (asked.push([shell, ...args]), '/opt/homebrew/bin:/usr/bin\n'), exists: () => false });

    expect(asked).toEqual([['/bin/zsh', '-ilc', 'printenv PATH']]);
    expect(env.PATH).toBe('/opt/homebrew/bin:/usr/bin');
  });

  it('leaves PATH alone on Windows and when the shell fails', async () => {
    const env = { SHELL: '/bin/zsh', PATH: '/usr/bin' } as NodeJS.ProcessEnv;
    await readLoginPath({ platform: 'win32', env, run: async () => '/x' });
    await readLoginPath({ platform: 'darwin', env, run: async () => Promise.reject(new Error('timeout')), list: () => [], exists: () => false });

    expect(env.PATH).toBe('/usr/bin');
  });

  it('finds node from nvm when the shell gives nothing', async () => {
    const env = { SHELL: '/bin/zsh', PATH: '/usr/bin', HOME: '/Users/v' } as NodeJS.ProcessEnv;
    const dirs: Record<string, string[]> = { '/Users/v/.nvm/versions/node': ['v18.20.4', 'v22.11.0', 'v20.9.0'] };
    await readLoginPath({ platform: 'darwin', env, run: async () => Promise.reject(new Error('timeout')), list: (dir) => dirs[dir] ?? [], exists: () => false });

    expect(env.PATH).toBe('/usr/bin:/Users/v/.nvm/versions/node/v22.11.0/bin');
  });

  it('adds known bins the login shell did not report', async () => {
    const env = { SHELL: '/bin/zsh', PATH: '/usr/bin:/bin', HOME: '/h' } as NodeJS.ProcessEnv;
    await readLoginPath({ platform: 'darwin', env, run: async () => '/usr/bin:/bin\n', list: () => [], exists: (bin) => bin === '/opt/homebrew/bin' });

    expect(env.PATH).toBe('/usr/bin:/bin:/opt/homebrew/bin');
  });

  it('keeps login entries first and still adds the known bins after them', async () => {
    const env = { SHELL: '/bin/zsh', PATH: '/usr/bin', HOME: '/h' } as NodeJS.ProcessEnv;
    await readLoginPath({ platform: 'darwin', env, run: async () => '/custom/bin:/usr/bin\n', list: () => [], exists: (bin) => bin === '/h/.bun/bin' });

    expect(env.PATH).toBe('/custom/bin:/usr/bin:/h/.bun/bin');
  });
});

describe.skipIf(process.platform !== 'darwin')('a shell that hangs', () => {
  const PATIENCE_MS = 300;

  it('is stopped, though an interactive shell ignores a polite stop', async () => {
    const begun = Date.now();
    await expect(runShell('/bin/zsh', ['-fic', 'sleep 4; echo late'], PATIENCE_MS)).rejects.toThrow();

    expect(Date.now() - begun).toBeLessThan(3000);
  });
});
