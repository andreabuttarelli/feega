import { describe, expect, it } from 'vitest';
import { SHAPE_IDS } from './face-shapes';
import { looksOf } from './project-face';

const NAMES = ['shop', 'atlas-docs', 'journal', 'studio-pages', 'notes-app', 'docs-site', 'landing-kit', 'feega-site', 'mail', 'blog'];

describe('looksOf', () => {
  it('gives a project the same look every time', () => {
    expect(looksOf(NAMES)).toEqual(looksOf([...NAMES].reverse()));
  });

  it('ignores repeated names', () => {
    expect(looksOf(['a', 'b', 'a'])).toEqual(looksOf(['a', 'b']));
  });

  it('never gives two neighbouring projects the same shape or the same tone', () => {
    const looks = looksOf(NAMES);
    const ordered = [...NAMES].sort();

    ordered.slice(1).forEach((name, at) => {
      expect(looks[name].shape).not.toBe(looks[ordered[at]].shape);
      expect(looks[name].tone).not.toBe(looks[ordered[at]].tone);
    });
  });

  it('uses every shape before repeating one', () => {
    const looks = looksOf(SHAPE_IDS.map((_, at) => `p${String(at).padStart(2, '0')}`));

    expect(new Set(Object.values(looks).map((look) => look.shape)).size).toBe(SHAPE_IDS.length);
  });

  it('gives chats with no project a look', () => {
    expect(looksOf([''])['']).toBeDefined();
  });
});
