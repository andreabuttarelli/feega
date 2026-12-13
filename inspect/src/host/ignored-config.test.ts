import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileEdits } from './file-edits';
import { IgnoreOp } from '../messages';
import { IGNORED_CONFIG, ignoredProblems, withIgnored } from './ignored-config';

const ENTRY = { id: 'check|link|/gone|src/Nav.svelte:3', text: 'Broken link' };
const OTHER = { id: 'copy|em-dash|src/Nav.svelte:9:1', text: 'Em dash' };

const project = () => mkdtempSync(join(tmpdir(), 'ignored-'));

describe('withIgnored', () => {
  it('adds a problem once', () => {
    const once = withIgnored('', IgnoreOp.Add, [ENTRY]);

    expect(withIgnored(once, IgnoreOp.Add, [ENTRY])).toBe(once);
    expect(JSON.parse(once).ignored).toEqual([ENTRY]);
  });

  it('restores only the named problem', () => {
    const both = withIgnored(withIgnored('', IgnoreOp.Add, [ENTRY]), IgnoreOp.Add, [OTHER]);

    expect(JSON.parse(withIgnored(both, IgnoreOp.Restore, [ENTRY])).ignored).toEqual([OTHER]);
  });

  it('leaves unreadable text alone when there is nothing to restore', () => {
    expect(withIgnored('not json', IgnoreOp.Restore, [ENTRY])).toBe('not json');
  });
});

describe('ignoring a problem in the history of the editor', () => {
  it('survives a reload, since it is read back from the project', async () => {
    const root = project();
    await fileEdits(root).problemsIgnored(IgnoreOp.Add, [ENTRY]);

    expect(await ignoredProblems(root)).toEqual([ENTRY]);
    expect(await ignoredProblems(root)).toEqual([ENTRY]);
    expect(readFileSync(join(root, IGNORED_CONFIG), 'utf8')).toContain(ENTRY.id);
  });

  it('shows in Changes as one edit', async () => {
    const edits = fileEdits(project());
    await edits.problemsIgnored(IgnoreOp.Add, [ENTRY]);

    expect(edits.history()).toHaveLength(1);
    expect(edits.history()[0]).toMatchObject({ prop: 'ignore', files: [IGNORED_CONFIG] });
  });

  it('restore brings it back and is undoable', async () => {
    const root = project();
    const edits = fileEdits(root);
    await edits.problemsIgnored(IgnoreOp.Add, [ENTRY]);
    await edits.problemsIgnored(IgnoreOp.Restore, [ENTRY]);

    expect(await ignoredProblems(root)).toEqual([]);

    await edits.undo();

    expect(await ignoredProblems(root)).toEqual([ENTRY]);
  });

  it('undo of the ignore shows the problem again', async () => {
    const root = project();
    const edits = fileEdits(root);
    await edits.problemsIgnored(IgnoreOp.Add, [ENTRY]);
    await edits.undo();

    expect(await ignoredProblems(root)).toEqual([]);
  });
});
