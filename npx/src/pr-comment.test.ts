import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IssueKind, Severity, pageProblems, type Issue } from '../../inspect/src/webview/site-issues';
import { COMMENT_MARKER, postPrComment, prComment, prTargetOf, runPrComment, type Comments } from './pr-comment';

const issue = (message: string, src: string | null): Issue => ({ kind: IssueKind.ImageNoAlt, severity: Severity.Warning, message, src, count: 1 });
const page = (route: string, issues: Issue[]) => pageProblems(route, route, issues, { checked: true, changed: false });

describe('the pull request comment', () => {
  it('counts the problems and lists page, problem, reason and file in a table', () => {
    const body = prComment([page('/', [issue('This image has no description: add an alt.', 'src/Hero.tsx:3:5')]), page('/pricing', [issue('Filler words: seamless.', null)])]);

    expect(body).toContain(COMMENT_MARKER);
    expect(body).toContain('Feega: 2 design problems in this PR');
    expect(body).toContain('| Page | Problem | Reason | File |');
    expect(body).toContain('| `/` | Image without a description | This image has no description: add an alt. | `src/Hero.tsx:3:5` |');
    expect(body).toContain('| `/pricing` | Image without a description | Filler words: seamless. |  |');
  });

  it('says so when nothing is wrong', () => {
    expect(prComment([page('/', [])])).toContain('Feega: no design problems in this PR');
  });

  it('uses the singular for one problem', () => {
    expect(prComment([page('/', [issue('x', null)])])).toContain('Feega: 1 design problem in this PR');
  });

  it('keeps a pipe or a line break in a reason from breaking the table', () => {
    expect(prComment([page('/', [issue('a | b\nc', null)])])).toContain('a \\| b c');
  });
});

describe('where the comment goes', () => {
  it('takes the repository and the number from flags first', () => {
    expect(prTargetOf({ repo: 'a/b', pr: 7 }, { GITHUB_REPOSITORY: 'x/y', GITHUB_REF: 'refs/pull/9/merge' })).toEqual({ repo: 'a/b', pr: 7 });
  });

  it('falls back to the GitHub Actions environment', () => {
    expect(prTargetOf({}, { GITHUB_REPOSITORY: 'x/y', GITHUB_REF: 'refs/pull/9/merge' })).toEqual({ repo: 'x/y', pr: 9 });
  });

  it('is null when the run is not a pull request', () => {
    expect(prTargetOf({}, { GITHUB_REPOSITORY: 'x/y', GITHUB_REF: 'refs/heads/main' })).toBeNull();
  });
});

function fake(existing: { id: number; body: string }[]) {
  const calls: string[] = [];
  const comments: Comments = {
    list: async () => existing,
    create: async () => void calls.push('create'),
    update: async (id) => void calls.push(`update ${id}`)
  };

  return { comments, calls };
}

describe('the sticky comment', () => {
  it('creates the comment the first time', async () => {
    const { comments, calls } = fake([{ id: 1, body: 'someone else' }]);

    await postPrComment(comments, 'body');

    expect(calls).toEqual(['create']);
  });

  it('updates its own comment instead of adding another', async () => {
    const { comments, calls } = fake([
      { id: 1, body: 'someone else' },
      { id: 5, body: `${COMMENT_MARKER}\nold` }
    ]);

    await postPrComment(comments, `${COMMENT_MARKER}\nnew`);

    expect(calls).toEqual(['update 5']);
  });
});

describe('npx feega pr-comment, through gh', () => {
  it('reads the report, lists the comments and creates ours', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'feega-pr-')), 'report.json');
    writeFileSync(file, JSON.stringify([page('/', [issue('x', 'src/A.tsx:1:1')])]));
    const calls: { args: string[]; input?: string }[] = [];
    const gh = async (args: string[], input?: string) => {
      calls.push({ args, input });
      return args.includes('--slurp') ? '[[]]' : '{}';
    };
    const said: string[] = [];

    const code = await runPrComment({ file, flags: {}, env: { GITHUB_REPOSITORY: 'a/b', GITHUB_REF: 'refs/pull/3/merge' }, gh, say: (line) => said.push(line) });

    expect(code).toBe(0);
    expect(calls[0].args).toContain('repos/a/b/issues/3/comments');
    expect(calls[1].args).toEqual(['api', '--method', 'POST', 'repos/a/b/issues/3/comments', '--input', '-']);
    expect(JSON.parse(calls[1].input ?? '').body).toContain('Feega: 1 design problem in this PR');
    expect(said).toEqual(['feega: commented on a/b#3']);
  });

  it('fails outside a pull request', async () => {
    const said: string[] = [];

    expect(await runPrComment({ file: 'none.json', flags: {}, env: {}, gh: async () => '', say: (line) => said.push(line) })).toBe(1);
    expect(said[0]).toContain('no pull request');
  });
});
