import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOG_FILE, Scope, parseLog } from '../../memory/memory-log';
import { OpKind } from '../../memory/memory-ops';
import { memoryFor } from './memory-files';
import { memoryHost } from './memory-host';
import { readFileSync } from 'node:fs';

const run = (cwd: string, ...args: string[]): string => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } });

const person = (root: string, chat: string) => memoryHost({ root: () => root, chat: () => ({ slug: 'designer', taint: null }), confirm: async () => true, now: Date.now, newId: () => `${chat}-${Math.random().toString(36).slice(2, 8)}`, waitMs: 1000, taintAsks: () => true });

const remember = (text: string, scope = Scope.Shared) => ({ chat: 'c', scope, op: { kind: OpKind.Remember as const, text } });

describe('team memory travels with the project, through git', () => {
  const origin = mkdtempSync(join(tmpdir(), 'memory-origin-'));
  run(origin, 'init', '-q', '--bare', '-b', 'main');

  const clone = (name: string): string => {
    const dir = join(mkdtempSync(join(tmpdir(), `memory-${name}-`)), 'app');
    execFileSync('git', ['clone', '-q', origin, dir], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' } });

    return dir;
  };

  it('a note one person saves is in the prompt of the next person after they pull', async () => {
    const ana = clone('ana');
    run(ana, 'checkout', '-q', '-b', 'main');
    await person(ana, 'ana').write(remember('ships on Fridays'));
    run(ana, 'add', '-A');
    run(ana, 'commit', '-q', '-m', 'memory');
    run(ana, 'push', '-q', 'origin', 'main');

    const ben = clone('ben');

    expect(await memoryFor(ben, 'designer')).toContain('- ships on Fridays');
  });

  it('notes two people add at the same time merge without a conflict, in the memory and in the log', async () => {
    const ana = clone('ana2');
    const ben = clone('ben2');
    run(ana, 'checkout', '-q', 'main');
    run(ben, 'checkout', '-q', 'main');

    await person(ana, 'ana').write(remember('uses the 8px scale'));
    await person(ben, 'ben').write(remember('legal approves pricing copy'));
    run(ana, 'add', '-A');
    run(ana, 'commit', '-q', '-m', 'ana memory');
    run(ana, 'push', '-q', 'origin', 'main');
    run(ben, 'add', '-A');
    run(ben, 'commit', '-q', '-m', 'ben memory');
    run(ben, 'pull', '-q', '--no-rebase', 'origin', 'main');

    const merged = (await memoryFor(ben, 'designer'))!;
    expect(merged).toContain('- uses the 8px scale');
    expect(merged).toContain('- legal approves pricing copy');
    expect(parseLog(readFileSync(join(ben, LOG_FILE), 'utf8')).filter((entry) => entry.type === 'change')).toHaveLength(3);
  });
});
