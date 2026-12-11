import { describe, expect, it } from 'vitest';
import { binOnPath, installHint, resolveBin } from './manager-bin';
import type { ToolPorts } from './tool-path';

const ports = (files: string[], platform = 'darwin'): ToolPorts => ({ platform, list: () => [], exists: (p) => files.includes(p) });

const ENV = { PATH: '/usr/bin:/bin' };
const NO_PROMPT = { COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' };
const INSTALL = ['install', '--reporter=append-only'];

const ROWS: { name: string; argv: string[]; files: string[]; want: { argv: string[]; env?: Record<string, string> } | { absent: string } }[] = [
  { name: 'pnpm found on the PATH runs as is', argv: ['pnpm', ...INSTALL], files: ['/usr/bin/pnpm'], want: { argv: ['pnpm', ...INSTALL], env: {} } },
  { name: 'pnpm missing, npx and corepack there: through npx, whose download needs no signature keys', argv: ['pnpm', ...INSTALL], files: ['/usr/bin/corepack', '/usr/bin/npx'], want: { argv: ['npx', '-y', 'pnpm@latest', ...INSTALL], env: {} } },
  { name: 'pnpm missing, only corepack: through corepack', argv: ['pnpm', ...INSTALL], files: ['/usr/bin/corepack'], want: { argv: ['corepack', 'pnpm', ...INSTALL], env: NO_PROMPT } },
    { name: 'pnpm missing, neither: reported', argv: ['pnpm', ...INSTALL], files: [], want: { absent: 'pnpm' } },
  { name: 'bun missing, corepack cannot run it: npx', argv: ['bun', 'install'], files: ['/usr/bin/corepack', '/usr/bin/npx'], want: { argv: ['npx', '-y', 'bun@latest', 'install'], env: {} } },
  { name: 'bun missing, no npx: reported', argv: ['bun', 'install'], files: ['/usr/bin/corepack'], want: { absent: 'bun' } },
  { name: 'npm missing: reported, nothing replaces it', argv: ['npm', 'install'], files: ['/usr/bin/corepack', '/usr/bin/npx'], want: { absent: 'npm' } },
  { name: 'pinned pnpm through npx, npx missing: reported', argv: ['npx', '-y', 'pnpm@9.1.0', 'install'], files: [], want: { absent: 'npx' } },
  { name: 'pinned pnpm through npx, npx there: as is', argv: ['npx', '-y', 'pnpm@9.1.0', 'install'], files: ['/bin/npx'], want: { argv: ['npx', '-y', 'pnpm@9.1.0', 'install'], env: {} } },
  { name: 'a command that is not a manager is left alone', argv: ['node', 'x.js'], files: [], want: { argv: ['node', 'x.js'], env: {} } }
];

describe('the package manager binary is resolved before the spawn', () => {
  it.each(ROWS)('$name', ({ argv, files, want }) => {
    expect(resolveBin(argv, ENV, ports(files))).toEqual(want);
  });
});

describe('looking a binary up on the PATH', () => {
  it('finds it in any directory of the PATH', () => {
    expect(binOnPath('pnpm', { PATH: '/a:/b' }, ports(['/b/pnpm']))).toBe(true);
    expect(binOnPath('pnpm', { PATH: '/a' }, ports(['/b/pnpm']))).toBe(false);
  });

  it('on Windows reads the Path key, splits on ; and tries the shim extensions', () => {
    const env = { Path: 'C:\\a;C:\\b' };

    expect(binOnPath('pnpm', env, ports(['C:\\b\\pnpm.cmd'], 'win32'))).toBe(true);
    expect(binOnPath('pnpm', env, ports(['C:\\b\\pnpm.ps1'], 'win32'))).toBe(false);
  });
});

describe('what to tell someone who has no manager', () => {
  it('names a command that installs it', () => {
    expect(installHint('pnpm')).toBe('npm install -g pnpm');
    expect(installHint('npm')).toBe('Node.js from https://nodejs.org');
  });
});
