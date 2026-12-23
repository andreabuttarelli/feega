import { describe, expect, it } from 'vitest';
import { studioFile } from './fixtures-studio';
import { readFigmaFile } from './read';

describe('the studio design system', () => {
  it('reads as twelve components, most of them with variants', () => {
    const components = readFigmaFile(studioFile()).components;

    expect(components).toHaveLength(12);
    expect(components.filter((component) => component.variants.length > 1)).toHaveLength(9);
  });
});
