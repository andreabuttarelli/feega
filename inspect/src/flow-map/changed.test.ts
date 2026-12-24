import { describe, expect, it } from 'vitest';
import { buildFlowMap } from './build';
import { memoryFiles } from './files';
import { Mark } from './types';

const files = memoryFiles({
  'package.json': '{}',
  'src/routes/+page.svelte': '<a href="/about">About</a>',
  'src/routes/about/+page.svelte': '<a href="/">Home</a>'
});

const marksOf = (dirty: string[] | null, route: string) => buildFlowMap({ project: 'p', files, dirty }).screens.find((screen) => screen.route === route)!.marks;

describe('changed marks', () => {
  it('marks a page whose file git reports as changed', () => {
    expect(marksOf(['src/routes/about/+page.svelte'], '/about')).toContain(Mark.Changed);
  });

  it('leaves the pages git does not list', () => {
    expect(marksOf(['src/routes/about/+page.svelte'], '/')).not.toContain(Mark.Changed);
  });

  it('marks nothing when the tree is clean', () => {
    expect(marksOf([], '/about')).not.toContain(Mark.Changed);
  });
});
