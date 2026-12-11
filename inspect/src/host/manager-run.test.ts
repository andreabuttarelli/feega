import { describe, expect, it } from 'vitest';
import { launchableOf } from './manager-run';
import type { ToolPorts } from '@feega/dev-run/tool-path';

const ports = (files: string[]): ToolPorts => ({ platform: 'darwin', list: () => [], exists: (p) => files.includes(p) });
const ENV = { PATH: '/usr/bin' };

describe('what is spawned for a package manager command', () => {
  it('runs a manager that is on the PATH as it is', () => {
    expect(launchableOf(['pnpm', 'install'], ENV, ports(['/usr/bin/pnpm']), false)).toEqual({ argv: ['pnpm', 'install'], env: {} });
  });

  it('falls back to corepack when the manager is missing', () => {
    expect(launchableOf(['pnpm', 'install'], ENV, ports(['/usr/bin/corepack']), false)).toEqual({ argv: ['corepack', 'pnpm', 'install'], env: { COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' } });
  });

  it('keeps the corepack rewrite of a pinned form and checks what it became', () => {
    const argv = ['npx', '-y', 'pnpm@9.1.0', 'install'];

    expect(launchableOf(argv, ENV, ports(['/usr/bin/corepack']), true)).toEqual({ argv: ['corepack', 'pnpm', 'install'], env: { COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' } });
  });

  it('reports the missing tool when nothing can run it', () => {
    expect(launchableOf(['pnpm', 'install'], ENV, ports([]), false)).toEqual({ absent: 'pnpm' });
  });
});
