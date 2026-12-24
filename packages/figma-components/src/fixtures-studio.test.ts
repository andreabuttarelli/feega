import { describe, expect, it } from 'vitest';
import { studioFile } from './fixtures-studio';
import { readFigmaFile } from './read';
import { Styling } from './emit-style';
import { Framework, planImport } from './import-plan';

describe('the studio design system', () => {
  it('reads as twelve components, most of them with variants', () => {
    const components = readFigmaFile(studioFile()).components;

    expect(components).toHaveLength(12);
    expect(components.filter((component) => component.variants.length > 1)).toHaveLength(9);
  });

  it.each([['icon-button.css'], ['checkbox.css']])('%s keeps a square frame', (sheet) => {
    const plan = planImport({ file: studioFile(), tokens: [], existing: [], links: {}, framework: Framework.React, styling: Styling.ScopedCss, directory: 'src/components' });
    const css = plan.files.find((file) => file.path.endsWith(sheet))!.content;
    const size = (side: string) => css.match(new RegExp(`${side}: (\\d+)px`))?.[1];

    expect(size('width')).toBeDefined();
    expect(size('width')).toBe(size('height'));
  });
});
