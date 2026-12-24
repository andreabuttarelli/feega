import { describe, expect, it } from 'vitest';
import { Kind, namesOf } from './names';

describe('naming files the way the editor does', () => {
  it('calls the root page home and a nested one by its route', () => {
    const { named } = namesOf(['src/routes/+page.svelte', 'src/routes/pricing/+page.svelte', 'src/routes/(app)/team/+page.svelte']);

    expect(named.map((one) => one.label)).toEqual(['home', 'pricing', 'team']);
    expect(named.every((one) => one.kind === Kind.Page)).toBe(true);
  });

  it('names pages of Next and file based routers', () => {
    const { named } = namesOf(['app/page.tsx', 'app/about/page.tsx', 'src/pages/index.astro', 'src/pages/docs/intro.astro', 'pages/contact.vue']);

    expect(named.map((one) => one.label)).toEqual(['home', 'about', 'docs/intro', 'contact']);
  });

  it('says a board by its name followed by board', () => {
    const { named } = namesOf(['.feega/boards/home/board.json', '.feega/boards/home/notes.md']);

    expect(named).toEqual([{ kind: Kind.Board, name: 'home', label: 'home, board', path: '.feega/boards/home/board.json' }]);
  });

  it('counts what is neither a page nor a board, and names a page once', () => {
    const { named, others } = namesOf(['src/routes/+page.svelte', 'src/routes/+page.ts', 'src/lib/a.ts', 'package.json']);

    expect(named.map((one) => one.label)).toEqual(['home']);
    expect(others).toBe(2);
  });
});
