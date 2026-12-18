import { describe, expect, it } from 'vitest';
import { layersOf, matches } from './css-layers';

const SHEET = `
  .title {
    font-size: 48px;
    padding: 8px;
  }

  @media (max-width: 767px) {
    .title {
      font-size: 28px;
    }
    .other {
      color: red;
    }
  }

  @media (min-width: 768px) and (max-width: 1023px) {
    .lead, .title {
      padding-left: 4px;
    }
  }

  @media (prefers-color-scheme: dark) {
    .title {
      color: white;
    }
  }

  .title:hover {
    color: blue;
  }

  .card .title {
    margin: 0;
  }
`;

describe('layersOf', () => {
  it('lists the declarations a class sets inside width media queries', () => {
    expect(layersOf(SHEET, ['title'])).toEqual([
      { property: 'font-size', range: { low: null, high: 768 } },
      { property: 'padding-left', range: { low: 768, high: 1024 } }
    ]);
  });

  it('ignores the base rule, themes and states', () => {
    const properties = layersOf(SHEET, ['title']).map((l) => l.property);
    expect(properties).not.toContain('color');
    expect(properties).not.toContain('padding');
  });

  it('reads an element by any of its classes', () => {
    expect(layersOf(SHEET, ['other']).map((l) => l.property)).toEqual(['color']);
  });

  it('reads nothing from a sheet without media queries', () => {
    expect(layersOf('.title { padding: 8px; }', ['title'])).toEqual([]);
  });
});

describe('matches', () => {
  it('matches a property and the shorthand that covers it', () => {
    expect(matches('padding-left', 'padding-left')).toBe(true);
    expect(matches('padding', 'padding-left')).toBe(true);
    expect(matches('border-radius', 'border-top-left-radius')).toBe(true);
    expect(matches('padding', 'margin-left')).toBe(false);
  });
});
