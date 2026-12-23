import { describe, expect, it } from 'vitest';
import { Kind as TokenKind } from '../../../../packages/live-edit/src/import-kinds';
import { fileKeyOf, tokensOfStyles, tokensOfVariables } from './figma-tokens';
import { COMPOSIO_STYLES, STYLES_FIXTURE, VARIABLES_FIXTURE } from './fixtures';

describe('fileKeyOf', () => {
  it('reads the key from a design, file or proto link', () => {
    expect(fileKeyOf('https://www.figma.com/design/AbC123xyz/My-file?node-id=1-2')).toBe('AbC123xyz');
    expect(fileKeyOf('https://figma.com/file/AbC123xyz/x')).toBe('AbC123xyz');
    expect(fileKeyOf('https://www.figma.com/proto/AbC123xyz/x')).toBe('AbC123xyz');
  });

  it('accepts a bare key', () => {
    expect(fileKeyOf(' AbC123xyz ')).toBe('AbC123xyz');
  });

  it('refuses anything else', () => {
    expect(fileKeyOf('https://example.com/design/abc')).toBeNull();
    expect(fileKeyOf('not a link')).toBeNull();
  });
});

describe('tokensOfStyles', () => {
  const tokens = tokensOfStyles(STYLES_FIXTURE);

  it('maps colours, radii, spacing, shadows and text styles', () => {
    expect(tokens).toEqual(
      expect.arrayContaining([
        { name: '--color-primary-500', kind: TokenKind.Color, value: '#3b82f6' },
        { name: '--radius-md', kind: TokenKind.Radius, value: '8px' },
        { name: '--spacing-4', kind: TokenKind.Spacing, value: '16px' },
        { name: '--shadow-card', kind: TokenKind.Shadow, value: '0px 4px 12px rgba(0, 0, 0, 0.25)' },
        { name: '--font-heading-h1', kind: TokenKind.Font, value: 'Inter' },
        { name: '--text-heading-h1', kind: TokenKind.Size, value: '48px' }
      ])
    );
  });

  it('accepts the payload as a JSON string', () => {
    expect(tokensOfStyles(JSON.stringify(STYLES_FIXTURE))).toEqual(tokens);
  });

  it('applies a colour style opacity', () => {
    expect(tokensOfStyles(COMPOSIO_STYLES)).toContainEqual({ name: '--color-overlay', kind: TokenKind.Color, value: 'rgba(0, 0, 0, 0.5)' });
  });

  it('reads per-corner radii', () => {
    expect(tokensOfStyles(COMPOSIO_STYLES)).toEqual(
      expect.arrayContaining([
        { name: '--radius-card', kind: TokenKind.Radius, value: '12px' },
        { name: '--radius-tab', kind: TokenKind.Radius, value: '8px 8px 0px 0px' }
      ])
    );
  });

  it('joins the visible layers of a shadow style', () => {
    expect(tokensOfStyles(COMPOSIO_STYLES)).toContainEqual({ name: '--shadow-elevated', kind: TokenKind.Shadow, value: '0px 4px 12px rgba(0, 0, 0, 0.1), inset 0px 1px 0px #ffffff' });
  });

  it('is empty for something that is not tokens', () => {
    expect(tokensOfStyles('oops')).toEqual([]);
    expect(tokensOfStyles(null)).toEqual([]);
  });
});

describe('tokensOfVariables', () => {
  const tokens = tokensOfVariables(VARIABLES_FIXTURE);

  it('gives the default mode no mode and the others their name', () => {
    expect(tokens).toEqual(
      expect.arrayContaining([
        { name: '--color-surface', kind: TokenKind.Color, value: '#ffffff' },
        { name: '--color-surface', kind: TokenKind.Color, value: '#111111', mode: 'Dark' },
        { name: '--radius-lg', kind: TokenKind.Radius, value: '12px' },
        { name: '--spacing-2', kind: TokenKind.Spacing, value: '8px' }
      ])
    );
  });

  it('skips strings and booleans', () => {
    expect(tokens.some((t) => t.name.includes('label'))).toBe(false);
  });

  it('resolves an alias to the value it points to', () => {
    expect(tokens).toContainEqual({ name: '--color-link', kind: TokenKind.Color, value: '#3b82f6' });
  });
});
