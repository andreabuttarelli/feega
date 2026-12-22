import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Place, Reason, settingsBackup } from './settings-backup';

const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function project(withGit = true) {
  const root = await mkdtemp(join(tmpdir(), 'feega-backup-root-'));
  const home = await mkdtemp(join(tmpdir(), 'feega-backup-home-'));
  dirs.push(root, home);
  withGit && execFileSync('git', ['init', '-q'], { cwd: root });
  await mkdir(join(root, '.feega', 'agents'), { recursive: true });
  await writeFile(join(root, '.feega', 'swarm.json'), '{"agents":2}');
  await writeFile(join(root, '.feega', 'agents', 'designer.md'), '---\nname: Designer\n---\n');

  return { root, home };
}

const clock = () => {
  let at = 1_000_000;

  return () => (at += 1000);
};

describe('settings backup', () => {
  it('keeps two snapshots taken in the same millisecond apart and in order', async () => {
    const { root, home } = await project();
    const backup = settingsBackup({ root, home, now: () => 5_000_000 });

    await backup.snapshot(Reason.Change);
    await writeFile(join(root, '.feega', 'swarm.json'), '{"agents":3}');
    await backup.snapshot(Reason.Discard);

    const list = (await backup.list()).filter((s) => s.place === Place.Home);
    expect(list.map((s) => s.reason)).toEqual([Reason.Discard, Reason.Change]);
  });

  it('copies .feega into the git dir and into the home folder', async () => {
    const { root, home } = await project();
    const backup = settingsBackup({ root, home, now: clock() });

    await backup.snapshot(Reason.Discard);

    const list = await backup.list();
    expect(list.map((s) => s.place).sort()).toEqual([Place.Home, Place.Project]);
    expect(await readdir(join(root, '.git', 'feega-backup'))).toHaveLength(1);
    expect(list.every((s) => s.files === 2 && s.reason === Reason.Discard)).toBe(true);
  });

  it('saves the other files when one can no longer be read, like a temporary file already renamed', async () => {
    const { root, home } = await project();
    const backup = settingsBackup({ root, home, now: clock() });
    const gone = join(root, '.feega', 'swarm.json.41.1.tmp');
    await writeFile(gone, '{}');
    await chmod(gone, 0);

    await backup.snapshot(Reason.Change);

    expect((await backup.list()).map((s) => s.files)).toEqual([2, 2]);
  });

  it('keeps the home copy when the repo and its .git are gone', async () => {
    const { root, home } = await project();
    const backup = settingsBackup({ root, home, now: clock() });
    await backup.snapshot(Reason.Change);

    await rm(root, { recursive: true, force: true });
    await mkdir(join(root, '.git'), { recursive: true });

    const list = await settingsBackup({ root, home, now: clock() }).list();
    expect(list.filter((s) => s.place === Place.Home)).toHaveLength(1);
  });

  it('works outside a git repository, home only', async () => {
    const { root, home } = await project(false);
    const backup = settingsBackup({ root, home, now: clock() });

    await backup.snapshot(Reason.Change);

    expect((await backup.list()).map((s) => s.place)).toEqual([Place.Home]);
  });

  it('skips a snapshot when nothing changed since the last one', async () => {
    const { root, home } = await project();
    const backup = settingsBackup({ root, home, now: clock() });

    await backup.snapshot(Reason.Change);
    await backup.snapshot(Reason.Change);
    await writeFile(join(root, '.feega', 'swarm.json'), '{"agents":3}');
    await backup.snapshot(Reason.Change);

    expect((await backup.list()).filter((s) => s.place === Place.Home)).toHaveLength(2);
  });

  it('snapshots nothing when there is no .feega folder', async () => {
    const { root, home } = await project();
    await rm(join(root, '.feega'), { recursive: true });
    const backup = settingsBackup({ root, home, now: clock() });

    await backup.snapshot(Reason.Change);

    expect(await backup.list()).toEqual([]);
  });

  it('keeps only the newest snapshots', async () => {
    const { root, home } = await project();
    const backup = settingsBackup({ root, home, now: clock(), keep: 3 });

    for (let n = 0; n < 6; n++) {
      await writeFile(join(root, '.feega', 'swarm.json'), `{"n":${n}}`);
      await backup.snapshot(Reason.Change);
    }

    const list = await backup.list();
    expect(list.filter((s) => s.place === Place.Home)).toHaveLength(3);
    expect(list.filter((s) => s.place === Place.Project)).toHaveLength(3);
  });

  it('restores a wiped .feega from the newest snapshot, from either place', async () => {
    const { root, home } = await project();
    const backup = settingsBackup({ root, home, now: clock() });
    await backup.snapshot(Reason.Discard);
    await rm(join(root, '.feega'), { recursive: true });
    await rm(join(root, '.git', 'feega-backup'), { recursive: true });

    const [fromHome] = await backup.list();
    await backup.restore(fromHome.id);

    expect(await readFile(join(root, '.feega', 'swarm.json'), 'utf8')).toBe('{"agents":2}');
    expect(await readFile(join(root, '.feega', 'agents', 'designer.md'), 'utf8')).toContain('Designer');
  });

  it('takes a snapshot of the current state before a restore', async () => {
    const { root, home } = await project();
    const backup = settingsBackup({ root, home, now: clock() });
    await backup.snapshot(Reason.Change);
    await writeFile(join(root, '.feega', 'swarm.json'), '{"agents":9}');

    const [first] = (await backup.list()).filter((s) => s.place === Place.Home);
    await backup.restore(first.id);

    const reasons = (await backup.list()).map((s) => s.reason);
    expect(reasons).toContain(Reason.Restore);
    expect(await readFile(join(root, '.feega', 'swarm.json'), 'utf8')).toBe('{"agents":2}');
  });

  it('refuses a snapshot id that points outside the backup folders', async () => {
    const { root, home } = await project();
    const backup = settingsBackup({ root, home, now: clock() });

    await expect(backup.restore('home:../../etc')).rejects.toThrow();
  });

  it('does not copy the preview cache', async () => {
    const { root, home } = await project();
    await mkdir(join(root, '.feega', 'preview'), { recursive: true });
    await writeFile(join(root, '.feega', 'preview', 'a.png'), 'x');
    const backup = settingsBackup({ root, home, now: clock() });

    await backup.snapshot(Reason.Change);

    expect((await backup.list())[0].files).toBe(2);
  });
});
