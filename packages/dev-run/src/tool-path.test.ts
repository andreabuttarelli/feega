import { describe, expect, it } from 'vitest';
import { managerBins, mergePaths, withToolBins, type ToolPorts } from './tool-path';

const ports = (existing: string[], dirs: Record<string, string[]> = {}, platform = 'darwin'): ToolPorts => ({ platform, exists: (p) => existing.includes(p), list: (d) => dirs[d] ?? [] });

const MINIMAL = { PATH: '/usr/bin:/bin', HOME: '/h' };

describe('tool path', () => {
  it('puts login entries first and keeps the current ones once', () => {
    expect(mergePaths('/opt/homebrew/bin:/usr/bin', '/usr/bin:/bin')).toBe('/opt/homebrew/bin:/usr/bin:/bin');
  });

  it('lists the bins of volta, fnm, asdf and nodenv', () => {
    expect(managerBins('/h', () => [])).toEqual(expect.arrayContaining(['/h/.volta/bin', '/h/.local/share/fnm/aliases/default/bin', '/h/.asdf/shims', '/h/.nodenv/shims']));
  });
});

const FOUND: { name: string; env: NodeJS.ProcessEnv; existing: string[]; dirs?: Record<string, string[]>; platform?: string; path: string }[] = [
  { name: 'homebrew on Apple silicon', env: MINIMAL, existing: ['/opt/homebrew/bin', '/opt/homebrew/sbin'], path: '/usr/bin:/bin:/opt/homebrew/bin:/opt/homebrew/sbin' },
  { name: 'homebrew on Intel', env: MINIMAL, existing: ['/usr/local/bin'], path: '/usr/bin:/bin:/usr/local/bin' },
  { name: 'pnpm home on macOS', env: MINIMAL, existing: ['/h/Library/pnpm'], path: '/usr/bin:/bin:/h/Library/pnpm' },
  { name: 'pnpm home from the environment', env: { ...MINIMAL, PNPM_HOME: '/custom/pnpm' }, existing: ['/custom/pnpm'], path: '/usr/bin:/bin:/custom/pnpm' },
  { name: 'bun and yarn', env: MINIMAL, existing: ['/h/.bun/bin', '/h/.yarn/bin'], path: '/usr/bin:/bin:/h/.bun/bin:/h/.yarn/bin' },
  { name: 'newest nvm node', env: MINIMAL, existing: [], dirs: { '/h/.nvm/versions/node': ['v18.1.0', 'v22.2.0'] }, path: '/usr/bin:/bin:/h/.nvm/versions/node/v22.2.0/bin' },
  { name: 'a bin already on the path stays where it was', env: { ...MINIMAL, PATH: '/opt/homebrew/bin:/usr/bin' }, existing: ['/opt/homebrew/bin', '/usr/local/bin'], path: '/opt/homebrew/bin:/usr/bin:/usr/local/bin' },
  { name: 'nothing known exists', env: MINIMAL, existing: [], path: '/usr/bin:/bin' },
  { name: 'no home: system bins only', env: { PATH: '/usr/bin' }, existing: ['/usr/local/bin', '/h/.bun/bin'], path: '/usr/bin:/usr/local/bin' },
  { name: 'no PATH at all', env: { HOME: '/h' }, existing: ['/usr/local/bin'], path: '/usr/local/bin' },
  { name: 'Windows uses ; and keeps the Path key', env: { Path: 'C:\\Windows', APPDATA: 'C:\\Users\\v\\AppData\\Roaming' }, existing: ['C:\\Users\\v\\AppData\\Roaming\\npm'], platform: 'win32', path: 'C:\\Windows;C:\\Users\\v\\AppData\\Roaming\\npm' }
];

describe('known tool bins join the PATH', () => {
  it.each(FOUND)('$name', ({ env, existing, dirs, platform, path }) => {
    const out = withToolBins(env, ports(existing, dirs, platform));
    const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'PATH';

    expect(out[key]).toBe(path);
  });

  it('adds no PATH when there is none and nothing is known', () => {
    expect(withToolBins({ HOME: '/h' }, ports([]))).toEqual({ HOME: '/h' });
  });

  it('leaves the given environment untouched', () => {
    const env = { ...MINIMAL };
    withToolBins(env, ports(['/usr/local/bin']));

    expect(env.PATH).toBe('/usr/bin:/bin');
  });
});
