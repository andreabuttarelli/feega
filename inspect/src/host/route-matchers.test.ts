import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listRoutes } from './project-routes';
import { Verdict, matcherNames, matchersOf } from './route-matchers';

function project(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'feega-matchers-'));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }

  return root;
}

const PURE = `import type { ParamMatcher } from '@sveltejs/kit';\nexport const match: ParamMatcher = (param: string) => ['aa', 'bb'].includes(param);`;

describe('matcherNames', () => {
  it('names the matcher of each param', () => {
    expect(matcherNames('/templates/[id=template]/[[page=num]]')).toEqual({ id: 'template', page: 'num' });
    expect(matcherNames('/blog/[slug]')).toEqual({});
  });
});

describe('matchers evaluated without the app', () => {
  it('accepts and rejects with a pure matcher', async () => {
    const verdict = await matchersOf(project({ 'src/params/ab.ts': PURE }));

    expect([verdict('/t/[x=ab]', '/t/aa'), verdict('/t/[x=ab]', '/t/cc')]).toEqual([Verdict.Accepts, Verdict.Rejects]);
  });

  it('cannot tell when the matcher imports app code', async () => {
    const verdict = await matchersOf(project({ 'src/params/ab.ts': `import { isId } from '$lib/ids';\nexport const match = (param) => isId(param);` }));

    expect(verdict('/t/[x=ab]', '/t/aa')).toBe(Verdict.Unknown);
  });

  it('gives up on a matcher that never returns', async () => {
    const verdict = await matchersOf(project({ 'src/params/ab.ts': `export const match = () => { while (true) {} };` }));

    expect(verdict('/t/[x=ab]', '/t/aa')).toBe(Verdict.Unknown);
  });

  it('has no opinion on a route without matchers', async () => {
    const verdict = await matchersOf(project({}));

    expect(verdict('/t/[x]', '/t/aa')).toBe(Verdict.Accepts);
  });
});

describe('examples follow the matchers', () => {
  it('gives each sibling route only the links its matcher accepts', async () => {
    const root = project({
      'src/params/ab.ts': PURE,
      'src/params/cd.ts': PURE.replace("['aa', 'bb']", "['cc', 'dd']"),
      'src/routes/t/[id=ab]/+page.svelte': '',
      'src/routes/t/[slug=cd]/+page.svelte': '',
      'src/routes/+page.svelte': '<a href="/t/cc">c</a><a href="/t/aa">a</a>'
    });
    const routes = await listRoutes(root);
    const sourcedOf = (route: string) => routes.find((r) => r.route === route)?.sourced;

    expect([sourcedOf('/t/[id=ab]'), sourcedOf('/t/[slug=cd]')]).toEqual([['/t/aa'], ['/t/cc']]);
  });
});
