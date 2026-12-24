import { describe, expect, it } from 'vitest';
import { Kind } from './import-kinds';
import { projectNameOf } from './token-names';

describe('projectNameOf', () => {
  const cases: [Kind, string, string][] = [
    [Kind.Color, 'color/primary/500', '--color-primary-500'],
    [Kind.Color, 'Colors/Brand Blue', '--color-brand-blue'],
    [Kind.Color, 'primary/500', '--color-primary-500'],
    [Kind.Radius, 'radius/md', '--radius-md'],
    [Kind.Spacing, 'Spacing / 4', '--spacing-4'],
    [Kind.Shadow, 'Elevation/Card', '--shadow-elevation-card'],
    [Kind.Font, 'Heading/H1', '--font-heading-h1'],
    [Kind.Size, 'Heading/H1', '--text-heading-h1']
  ];

  for (const [kind, figma, name] of cases) {
    it(`${kind} ${figma} becomes ${name}`, () => {
      expect(projectNameOf(kind, figma)).toBe(name);
    });
  }

  it('drops characters a CSS variable cannot hold', () => {
    expect(projectNameOf(Kind.Color, 'Brand/Blue (dark)!')).toBe('--color-brand-blue-dark');
  });
});
