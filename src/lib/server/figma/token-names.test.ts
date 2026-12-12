import { describe, expect, it } from 'vitest';
import { TokenKind, projectNameOf } from './token-names';

describe('projectNameOf', () => {
  const cases: [TokenKind, string, string][] = [
    [TokenKind.Color, 'color/primary/500', '--color-primary-500'],
    [TokenKind.Color, 'Colors/Brand Blue', '--color-brand-blue'],
    [TokenKind.Color, 'primary/500', '--color-primary-500'],
    [TokenKind.Radius, 'radius/md', '--radius-md'],
    [TokenKind.Spacing, 'Spacing / 4', '--spacing-4'],
    [TokenKind.Shadow, 'Elevation/Card', '--shadow-elevation-card'],
    [TokenKind.Font, 'Heading/H1', '--font-heading-h1'],
    [TokenKind.Size, 'Heading/H1', '--text-heading-h1']
  ];

  for (const [kind, figma, name] of cases) {
    it(`${kind} ${figma} becomes ${name}`, () => {
      expect(projectNameOf(kind, figma)).toBe(name);
    });
  }

  it('drops characters a CSS variable cannot hold', () => {
    expect(projectNameOf(TokenKind.Color, 'Brand/Blue (dark)!')).toBe('--color-brand-blue-dark');
  });
});
