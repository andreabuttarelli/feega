import { describe, expect, it } from 'vitest';
import { Doer, OUTSIDE_LABEL, foldersOf, hasFace, type Mark } from './who-working';

const NOW = 1_000_000;
const pages = [
  { route: '/sources', file: 'src/routes/sources/+page.svelte', dynamic: false },
  { route: '/billing', file: 'src/routes/billing/+page.svelte', dynamic: false }
];
const mark = (doer: Doer, file: string, at = NOW - 1000): Mark => ({ worker: doer, name: 'x', what: 'editing', file, at });
const rows = (marks: Mark[], seen: { file: string; at: number }[] = []) => foldersOf({ pages, marks, seen, titles: {}, now: NOW });

describe('who is working where', () => {
  it('puts the folder somebody works in first', () => {
    const [first] = rows([mark(Doer.Feego, 'src/routes/billing/+page.svelte')]);

    expect(first.route).toBe('/billing');
    expect(first.doing?.worker).toBe(Doer.Feego);
  });

  it('calls a change nobody claims "changed outside Feega", never a name', () => {
    const [first] = rows([], [{ file: 'src/routes/sources/+page.svelte', at: NOW - 500 }]);

    expect(first.doing).toMatchObject({ worker: Doer.Outside, what: OUTSIDE_LABEL, name: '' });
  });

  it('does not call outside a change that Feego just made', () => {
    const feego = mark(Doer.Feego, 'src/routes/sources/+page.svelte', NOW - 2000);
    const [first] = rows([feego], [{ file: feego.file, at: NOW - 1500 }]);

    expect(first.doing?.worker).toBe(Doer.Feego);
  });

  it('leaves a folder quiet after the active window', () => {
    expect(rows([mark(Doer.You, 'src/routes/sources/+page.svelte', NOW - 10 * 60_000)]).every((row) => row.doing === null)).toBe(true);
  });
});

describe('who gets a face', () => {
  it('gives a face to Feego and agents, never to you or to an outside change', () => {
    expect([Doer.Feego, Doer.Agent].every(hasFace)).toBe(true);
    expect([Doer.You, Doer.Outside].some(hasFace)).toBe(false);
  });
});
