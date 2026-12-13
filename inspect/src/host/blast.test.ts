import { describe, expect, it } from 'vitest';
import type { Item } from '@feega/live-edit/design-system';
import { ImpactKind, type Impact } from '../messages';
import { blastOf, blastView, tokenImpactOf } from './blast';

const sites = (n: number) => Array.from({ length: n }, (_, i) => ({ file: `src/p${i}.svelte`, line: i + 1 }));

describe('blastOf', () => {
  it('a component counts the files that use it', () => {
    expect(blastOf({ kind: ImpactKind.Component, name: 'Button', files: sites(3) })).toEqual({ name: 'Button', places: 3, sites: sites(3) });
  });

  it('a class counts its elements', () => {
    expect(blastOf({ kind: ImpactKind.Class, name: 'card', elements: 5, files: sites(2) })).toEqual({ name: '.card', places: 5, sites: sites(2) });
  });

  it('a token counts its uses', () => {
    expect(blastOf({ kind: ImpactKind.Token, name: '--brand', places: 7, files: sites(4) })).toEqual({ name: '--brand', places: 7, sites: sites(4) });
  });

  it('stays quiet for local, unknown and a single place', () => {
    const quiet: Impact[] = [{ kind: ImpactKind.Local }, { kind: ImpactKind.Unknown, reason: 'x' }, { kind: ImpactKind.Component, name: 'A', files: sites(1) }, { kind: ImpactKind.Class, name: 'a', elements: 1, files: sites(1) }];

    expect(quiet.map(blastOf)).toEqual([null, null, null, null]);
  });
});

describe('blastView', () => {
  it('reads "used in N places"', () => {
    expect(blastView({ name: 'Button', places: 3, sites: sites(3) }).label).toBe('Button used in 3 places');
  });
});

describe('tokenImpactOf', () => {
  const use = (file: string, line: number) => ({ file, line, col: 1, text: 'var(--brand)', rewrite: 0, prefix: '', part: '' });
  const items = [{ id: '1', kind: 'colour', value: '#f50', token: { name: '--brand', raw: '#f50', at: {}, modes: {} }, uses: [use('a.css', 1), use('a.css', 9), use('b.css', 2)] }] as unknown as Item[];

  it('finds the token named in a var() value and lists one site per file', () => {
    expect(tokenImpactOf(items, 'var(--brand)')).toEqual({ kind: ImpactKind.Token, name: '--brand', places: 3, files: [{ file: 'a.css', line: 1 }, { file: 'b.css', line: 2 }] });
  });

  it('is null when the value is not a known token', () => {
    expect(tokenImpactOf(items, 'var(--other)')).toBeNull();
    expect(tokenImpactOf(items, '12px')).toBeNull();
  });
});
