import { describe, expect, it } from 'vitest';
import { checkPlan, countsOf, exitCodeOf, regressionsOf, verdictOf } from './check-touched.mjs';

const graph = {
  'inspect/src/host/a.ts': ['inspect/src/host/b.ts'],
  'inspect/src/host/b.ts': [],
  'inspect/src/host/c.ts': ['inspect/src/host/a.ts'],
  'inspect/src/host/a.test.ts': ['inspect/src/host/a.ts'],
  'inspect/src/host/b.test.ts': ['inspect/src/host/b.ts'],
  'inspect/src/host/c.test.ts': ['inspect/src/host/c.ts'],
  'inspect/src/webview/V.svelte': ['inspect/src/host/b.ts'],
  'inspect/src/webview/V.dom.test.ts': ['inspect/src/webview/V.svelte'],
  'src/lib/x.ts': [],
  'src/lib/x.test.ts': ['src/lib/x.ts'],
  'packages/boards/src/f.ts': [],
  'packages/boards/src/f.test.ts': ['packages/boards/src/f.ts'],
  'mobile/src/m.ts': [],
  'mobile/src/m.test.ts': ['mobile/src/m.ts']
};

describe('what check:touched runs', () => {
  it('runs the test of the file that changed and the tests of its direct importers', () => {
    const plan = checkPlan(['inspect/src/host/b.ts'], graph);

    expect(plan.tests.sort()).toEqual(['inspect/src/host/a.test.ts', 'inspect/src/host/b.test.ts']);
  });

  it('stops at the direct importers', () => {
    expect(checkPlan(['inspect/src/host/b.ts'], graph).tests).not.toContain('inspect/src/host/c.test.ts');
  });

  it('runs a changed test by itself', () => {
    expect(checkPlan(['src/lib/x.test.ts'], graph).tests).toEqual(['src/lib/x.test.ts']);
  });

  it('sends component tests to the dom run', () => {
    const plan = checkPlan(['inspect/src/webview/V.svelte'], graph);

    expect(plan.dom).toEqual(['inspect/src/webview/V.dom.test.ts']);
    expect(plan.tests).toEqual([]);
  });

  it('names each project to type check once', () => {
    const plan = checkPlan(['inspect/src/host/b.ts', 'inspect/src/host/a.ts', 'src/lib/x.ts', 'packages/boards/src/f.ts'], graph);

    expect(plan.projects.sort()).toEqual(['inspect', 'root']);
  });

  it('lints the workflow files that changed', () => {
    const plan = checkPlan(['.github/workflows/vscode-release.yml', '.github/workflows/ci.yaml', '.github/CODEOWNERS', 'docs/a.yml'], graph);

    expect(plan.workflows).toEqual(['.github/workflows/vscode-release.yml', '.github/workflows/ci.yaml']);
  });

  it('ignores files that no test or type check reads', () => {
    expect(checkPlan(['web-docs/a.md', 'README.md'], graph)).toEqual({ tests: [], dom: [], mobile: [], landing: [], projects: [], workflows: [] });
  });

  it('runs landing tests apart from the root ones', () => {
    const plan = checkPlan(['landing/src/lib/a.test.ts'], graph);

    expect(plan.landing).toEqual(['landing/src/lib/a.test.ts']);
    expect(plan.tests).toEqual([]);
  });

  it('runs mobile tests and its type check apart from the root ones', () => {
    const plan = checkPlan(['mobile/src/m.ts'], graph);

    expect(plan.mobile).toEqual(['mobile/src/m.test.ts']);
    expect(plan.tests).toEqual([]);
    expect(plan.projects).toEqual(['mobile']);
  });
});

describe('what check:touched reports', () => {
  it('says a timeout was not checked, apart from a failure', () => {
    expect(verdictOf({ timedOut: true, code: 1 })).toBe('TIMED OUT, not checked');
    expect(verdictOf({ timedOut: false, code: 1 })).toBe('FAILED');
    expect(verdictOf({ timedOut: false, code: 0 })).toBe('ok');
  });

  it('exits 1 for a failure, 2 when only timeouts, 0 when all pass', () => {
    const ok = { timedOut: false, code: 0 };
    const slow = { timedOut: true, code: 1 };
    const bad = { timedOut: false, code: 1 };

    expect(exitCodeOf([ok])).toBe(0);
    expect(exitCodeOf([ok, slow])).toBe(2);
    expect(exitCodeOf([ok, slow, bad])).toBe(1);
  });
});

describe('the type error ratchet', () => {
  const lines = ['1 ERROR "inspect/src/a.ts" 3:1 "x"', '1 ERROR "inspect/src/a.ts" 4:1 "y"', '1 ERROR "inspect/src/b.ts" 1:1 "z"', '1 WARNING "inspect/src/a.ts" 1:1 "w"'];

  it('counts errors per file and ignores warnings', () => {
    expect(countsOf(lines)).toEqual({ 'inspect/src/a.ts': 2, 'inspect/src/b.ts': 1 });
  });

  it('fails a touched file only when its count rose above the baseline', () => {
    const counts = countsOf(lines);

    expect(regressionsOf(counts, { 'inspect/src/a.ts': 2, 'inspect/src/b.ts': 0 }, ['inspect/src/a.ts', 'inspect/src/b.ts'])).toEqual(['inspect/src/b.ts: 1 errors, baseline 0']);
    expect(regressionsOf(counts, { 'inspect/src/a.ts': 3 }, ['inspect/src/a.ts'])).toEqual([]);
  });

  it('ignores a file that was not touched', () => {
    expect(regressionsOf(countsOf(lines), {}, ['inspect/src/c.ts'])).toEqual([]);
  });
});
