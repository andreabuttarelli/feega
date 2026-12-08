import { describe, expect, it } from 'vitest';
import { COMMIT_TRAILER, commitEdits, type RepoPort } from './service';
import { Refusal } from './apply';

function memoryPort(initial: Record<string, string>) {
  const state = { files: { ...initial }, commits: [] as { files: Record<string, string>; message: string; parent: string }[], head: 'sha0' };
  const port: RepoPort = {
    head: async () => state.head,
    files: async () => Object.entries(state.files).map(([path, text]) => ({ path, text })),
    commit: async (files, message, parent) => {
      state.commits.push({ files: Object.fromEntries(files.map((f) => [f.path, f.text])), message, parent });
      files.forEach((f) => (state.files[f.path] = f.text));
      state.head = `sha${state.commits.length}`;

      return state.head;
    }
  };

  return { port, state };
}

const EDIT = { file: 'a.html', before: 'Hello', after: 'Hi', occurrence: 0 };

describe('commitEdits', () => {
  it('makes one commit with the Feega trailer on top of the observed head', async () => {
    const { port, state } = memoryPort({ 'a.html': '<p>Hello</p>', 'b.html': '<p>Other</p>' });

    const out = await commitEdits(port, [EDIT]);

    expect(out).toEqual({ ok: true, sha: 'sha1', changed: ['a.html'] });
    expect(state.commits).toHaveLength(1);
    expect(state.commits[0]).toMatchObject({ parent: 'sha0', files: { 'a.html': '<p>Hi</p>' } });
    expect(state.commits[0].message).toContain(COMMIT_TRAILER);
  });

  it('commits nothing when the literal changed at HEAD', async () => {
    const { port, state } = memoryPort({ 'a.html': '<p>Hello there</p>' });

    const out = await commitEdits(port, [EDIT]);

    expect(out).toMatchObject({ ok: false, refusal: Refusal.Moved });
    expect(state.commits).toHaveLength(0);
  });

  it('commits nothing when one of several edits is refused', async () => {
    const { port, state } = memoryPort({ 'a.html': '<p>Hello</p>' });

    const out = await commitEdits(port, [EDIT, { ...EDIT, before: 'Gone', after: 'x' }]);

    expect(out.ok).toBe(false);
    expect(state.commits).toHaveLength(0);
  });
});
