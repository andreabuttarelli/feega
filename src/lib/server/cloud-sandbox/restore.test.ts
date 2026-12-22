import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { QUIET_MS, TICK_MS, autosaveTick, memorySaved, resumeShaOf } from './autosave';
import { bootstrapScript } from './bootstrap';
import { fakeBox } from './testing/fake-box';
import { fakeGithub } from './testing/fake-github-write';

const NOW = Date.UTC(2026, 11, 22);
const EDIT = 'the sentence nobody saved by hand';
const sha1 = (text: string) => createHash('sha1').update(Buffer.from(text)).digest('hex');

let dir = '';

beforeAll(() => void (dir = mkdtempSync(join(tmpdir(), 'feega-restore-'))));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('files really restored on reopen', () => {
  it('extracts the tarball of the autosave commit into the app folder and the edit is there', async () => {
    const box = fakeBox({ 'a.txt': 'one', 'src/b.txt': 'two' });
    const gh = fakeGithub();
    const store = memorySaved();
    const project = { id: 'p1', orgId: 'org-1', repo: 'acme/site', baseSha: 'abc123', name: 'site' };
    const github = { ...gh, baseEntries: async () => [{ path: 'a.txt', mode: '100644', sha: sha1('one') }, { path: 'src/b.txt', mode: '100644', sha: sha1('two') }] };
    const tick = (nowMs: number) => autosaveTick({ run: box.run, gh: github, store, busy: new Set(), nowMs, project });
    await tick(NOW);
    box.edit('a.txt', EDIT);
    box.edit('src/new.txt', 'added');
    await tick(NOW + TICK_MS);
    await tick(NOW + TICK_MS + QUIET_MS);
    const resume = resumeShaOf(await store.get('p1'), 'abc123');

    const archive = join(dir, 'archive.tgz');
    const staged = join(dir, 'staged', `acme-site-${resume}`);
    const baseFiles: Record<string, string> = { 'a.txt': 'one', 'src/b.txt': 'two' };
    for (const [path, text] of Object.entries(baseFiles)) {
      mkdirSync(dirname(join(staged, path)), { recursive: true });
      writeFileSync(join(staged, path), text);
    }
    for (const entry of gh.trees.at(-1)!.entries as { path: string; sha: string }[]) {
      mkdirSync(dirname(join(staged, entry.path)), { recursive: true });
      writeFileSync(join(staged, entry.path), Buffer.from(gh.blobs.get(entry.sha)!, 'base64'));
    }
    execFileSync('tar', ['czf', archive, '-C', join(dir, 'staged'), `acme-site-${resume}`]);

    const script = bootstrapScript({ repo: 'acme/site', sha: resume, hostPackage: 'feega@0.5.9' });
    expect(script).toContain(`tarball/${resume}`);

    const lines = script.split('\n').filter((line) => line.startsWith('cd /vercel/app') || line.startsWith('curl -fsSL -o') || line.startsWith('tar xzf') || line.startsWith('rm -f /vercel/repo.tgz'));
    const app = join(dir, 'app');
    mkdirSync(app, { recursive: true });
    const fetched = `curl() { cp ${archive} "$3"; }`;
    execFileSync('bash', ['-c', `set -e\n${fetched}\n${lines.join('\n').replaceAll('/vercel', dir)}`]);

    expect(readFileSync(join(app, 'a.txt'), 'utf8')).toBe(EDIT);
    expect(readFileSync(join(app, 'src/new.txt'), 'utf8')).toBe('added');
    expect(readFileSync(join(app, 'src/b.txt'), 'utf8')).toBe('two');
  });
});
