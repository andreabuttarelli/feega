import { mkdtemp, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { childEnv } from './fn-env';
import { realFnRunner, type FnCall } from './fn-runner';

async function project(source: string, name = 'fns.mjs') {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'fn-run-')));
  await writeFile(join(root, name), source);

  return root;
}

const call = (root: string, fn: string, args: unknown[] = [], extra: Partial<FnCall> = {}): FnCall => ({ root, file: join(root, 'fns.mjs'), fn, args, env: { PATH: process.env.PATH ?? '' }, ...extra });

describe('the runner', () => {
  it('passes the arguments as JSON and returns the JSON the function returns', async () => {
    const root = await project('export async function update(key, patch) { return { key, patch, ok: true }; }');
    const outcome = await realFnRunner(call(root, 'update', [{ id: 1 }, { title: 'x' }]));

    expect(outcome).toMatchObject({ ok: true, value: { key: { id: 1 }, patch: { title: 'x' }, ok: true } });
  });

  it('runs with the project root as the working directory', async () => {
    const root = await project('export const where = () => process.cwd();');

    expect(await realFnRunner(call(root, 'where'))).toMatchObject({ ok: true, value: root });
  });

  it('surfaces the error of a function that throws', async () => {
    const root = await project("export const list = () => { throw new Error('connection refused'); };");

    expect(await realFnRunner(call(root, 'list'))).toMatchObject({ ok: false, message: 'connection refused' });
  });

  it('refuses a name that is not an exported function', async () => {
    const root = await project('export const list = () => [];');

    expect(await realFnRunner(call(root, 'drop'))).toMatchObject({ ok: false, message: 'The file exports no function named "drop"' });
  });

  it('keeps console output out of the result', async () => {
    const root = await project("export const list = () => { console.log('noise'); return [1]; };");

    expect(await realFnRunner(call(root, 'list'))).toMatchObject({ ok: true, value: [1] });
  });

  it('says so when the result is not JSON', async () => {
    const root = await project('export const list = () => 10n;');
    const outcome = await realFnRunner(call(root, 'list'));

    expect(outcome.ok).toBe(false);
  });

  it('stops a function that runs too long and kills what it started', async () => {
    const root = await project(
      "import { spawn } from 'node:child_process'; export const hang = () => new Promise(() => { const child = spawn('sleep', ['30'], { stdio: 'ignore' }); console.error('child ' + child.pid); setInterval(() => {}, 1000); });"
    );
    const outcome = await realFnRunner(call(root, 'hang', [], { timeoutMs: 1500 }));

    expect(outcome).toMatchObject({ ok: false, message: 'Timed out after 1.5 s' });
    const pid = Number(/child (\d+)/.exec((outcome as { detail?: string }).detail ?? '')?.[1]);
    await new Promise((done) => setTimeout(done, 300));

    expect(Number.isInteger(pid)).toBe(true);
    expect(() => process.kill(pid, 0)).toThrow();
  });

  it('stops a function that prints more than the cap', async () => {
    const root = await project("export const big = () => 'x'.repeat(5000);");

    expect(await realFnRunner(call(root, 'big', [], { maxBytes: 1000 }))).toMatchObject({ ok: false, message: 'The output is over the 1000 byte limit' });
  });
});

describe('the child environment', () => {
  const host = { PATH: process.env.PATH ?? '', HOME: '/home/me', FEEGA_TOKEN: 'feega_abc', FEEGA_RELAY_TOKEN: 'relay', SUPABASE_SERVICE_ROLE_KEY: 'srv', RELAY_SECRET: 'r', ANTHROPIC_API_KEY: 'sk-ant' };
  const declared = { DATABASE_URL: 'postgres://db', FEEGA_PROJECT_NOTE: 'nope' };

  it('holds PATH and what the project env files declare, nothing of the host', () => {
    expect(childEnv(declared, host)).toEqual({ PATH: host.PATH, DATABASE_URL: 'postgres://db' });
  });

  it('shows no Feega secret to a function that dumps its environment', async () => {
    const root = await project('export const env = () => process.env;');
    const outcome = await realFnRunner(call(root, 'env', [], { env: childEnv(declared, host) }));
    const text = JSON.stringify(outcome);

    for (const secret of ['feega_abc', 'relay', 'srv', 'sk-ant', '/home/me', 'FEEGA_', 'SUPABASE', 'RELAY_', 'ANTHROPIC']) {
      expect(text).not.toContain(secret);
    }
    expect(text).toContain('postgres://db');
  });
});
