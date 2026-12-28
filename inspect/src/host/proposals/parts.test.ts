import { describe, expect, it } from 'vitest';
import type { FileChange } from '@feega/live-edit/files';
import { keptChanges, proposalParts } from './parts';

const PAGE = 'src/routes/+page.svelte';
const BEFORE = ['<script>', "  let name = 'a';", '</script>', '', '<h1>Old title</h1>', '<p>one</p>', '<p>two</p>', '<p>three</p>', '<footer>Old footer</footer>', ''].join('\n');

const change = (after: string, before = BEFORE, path = PAGE): FileChange => ({ path, before, after });
const titlesOf = (files: FileChange[]) => proposalParts(files).changes.map((c) => c.title);
const keep = (files: FileChange[], ids: number[], titles = []) => {
  const parts = proposalParts(files, titles);
  const out = keptChanges(files, { version: parts.version, keep: ids.map((i) => parts.changes[i].id) }, titles);
  if (!out.ok) {
    throw new Error(out.reason);
  }

  return out.changes;
};

describe('splitting a proposal', () => {
  const two = change(BEFORE.replace('Old title', 'New title').replace('Old footer', 'New footer'));

  it('makes one change per separate edit, named by file and line', () => {
    expect(titlesOf([two])).toEqual(['+page.svelte, line 5', '+page.svelte, line 9']);
  });

  it('takes the title the agent gave, and joins edits that share one', () => {
    const titles = [{ file: PAGE, line: 5, title: 'Rename' }, { file: PAGE, line: 9, title: 'Rename' }];

    expect(proposalParts([two], titles).changes).toMatchObject([{ title: 'Rename', added: 2, removed: 2 }]);
  });

  it('shows the changed lines of each change', () => {
    const [first] = proposalParts([two]).changes;

    expect(first).toMatchObject({ added: 1, removed: 1, linked: [] });
    expect(first.files[0].hunks[0].lines.map((l) => l.text)).toContain('<h1>New title</h1>');
  });

  it('does not show a neighbouring change as context', () => {
    const [first] = proposalParts([change(BEFORE.replace('Old title', 'New title').replace('<p>two</p>', '<p>2</p>'))]).changes;

    expect(first.files[0].hunks[0].lines.map((l) => l.text)).toEqual(['</script>', '', '<h1>Old title</h1>', '<h1>New title</h1>', '<p>one</p>']);
  });

  it('keeps only the chosen change', () => {
    expect(keep([two], [1])).toEqual([change(BEFORE.replace('Old footer', 'New footer'))]);
  });

  it('writes no file when nothing in it is kept', () => {
    const files = [two, change('b\n', 'a\n', 'src/x.css')];

    expect(keep(files, [2]).map((c) => c.path)).toEqual(['src/x.css']);
  });

  it('refuses when the proposal changed since it was shown', () => {
    const out = keptChanges([two], { version: 'old', keep: ['c1'] });

    expect(out.ok).toBe(false);
  });
});

describe('changes that need each other', () => {
  const linksOf = (files: FileChange[]) => proposalParts(files).changes.map((c) => c.linked);

  it('links a use to the line that declares it', () => {
    const after = BEFORE.replace("let name = 'a';", "let name = 'a';\n  const greeting = 'hi';").replace('<p>three</p>', '<p>{greeting}</p>');

    expect(linksOf([change(after)])).toEqual([['c2'], ['c1']]);
  });

  it('links a removed declaration to the removal of its use', () => {
    const before = BEFORE.replace('<p>three</p>', '<p>{name}</p>');
    const after = before.replace("  let name = 'a';\n", '').replace('<p>{name}</p>', '<p>three</p>');

    expect(linksOf([change(after, before)])).toEqual([['c2'], ['c1']]);
  });

  it('links an opening tag to its closing tag', () => {
    const after = BEFORE.replace('<p>one</p>', '<div>\n<p>one</p>').replace('<p>three</p>', '<p>three</p>\n</div>');

    expect(linksOf([change(after)])).toEqual([['c2'], ['c1']]);
  });

  it('links an import to the new file it loads', () => {
    const page = change(BEFORE.replace("let name = 'a';", "import Hero from '$lib/Hero.svelte';\n  let name = 'a';"));

    expect(linksOf([page, change('<h1>Hi</h1>\n', '', 'src/lib/Hero.svelte')])).toEqual([['c2'], ['c1']]);
  });

  it('will not keep one of two changes that go together', () => {
    const files = [change(BEFORE.replace('<p>one</p>', '<div>\n<p>one</p>').replace('<p>three</p>', '<p>three</p>\n</div>'))];
    const parts = proposalParts(files);

    expect(keptChanges(files, { version: parts.version, keep: ['c1'] }).ok).toBe(false);
  });

  it('leaves unrelated edits apart', () => {
    const after = BEFORE.replace('Old title', 'New title').replace('Old footer', 'New footer');

    expect(linksOf([change(after)])).toEqual([[], []]);
  });

  it('does not take a self-closing tag beside an open one for something left open', () => {
    const after = BEFORE.replace('<p>one</p>', '<div onclick={() => go()}><Img src="a" /></div>').replace('<p>three</p>', '<section>\n<Icon size={2} />\n</section>').replace("let name = 'a';", "let name = 'b';");

    expect(linksOf([change(after)])).toEqual([[], [], []]);
  });
});
