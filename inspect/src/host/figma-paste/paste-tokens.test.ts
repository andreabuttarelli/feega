import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Kind } from '@feega/live-edit/import-kinds';
import { figmaMessage, type FigmaMessage, type FigmaNode } from './clipboard';
import { tokensOfPaste } from './paste-tokens';

const GUID = (localID: number) => ({ sessionID: 1, localID });

const styled = (id: number, styleType: string, extra: Partial<FigmaNode>): Partial<FigmaNode> => ({ guid: GUID(id), type: 'ROUNDED_RECTANGLE', styleType, ...extra } as Partial<FigmaNode>);

const made = (...nodes: Partial<FigmaNode>[]): FigmaMessage => ({ meta: {}, nodes: nodes as FigmaNode[], blobs: [] });

describe('the styles a paste carries become tokens', () => {
  it('a fill style is a colour, opaque as hex and translucent as rgba', () => {
    const tokens = tokensOfPaste(made(styled(2, 'FILL', { name: 'Brand/Primary', fillPaints: [{ type: 'SOLID', color: { r: 1, g: 0, b: 0, a: 1 } }] }), styled(3, 'FILL', { name: 'Overlay', fillPaints: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 0.5 } }] })));

    expect(tokens).toEqual([
      { name: '--color-brand-primary', kind: Kind.Color, value: '#ff0000' },
      { name: '--color-overlay', kind: Kind.Color, value: 'rgba(0, 0, 0, 0.5)' }
    ]);
  });

  it('a text style is a font and a size', () => {
    const tokens = tokensOfPaste(made(styled(2, 'TEXT', { type: 'TEXT', name: 'Heading/H1', fontName: { family: 'Inter', style: 'Bold' }, fontSize: 48 })));

    expect(tokens).toEqual([
      { name: '--font-heading-h1', kind: Kind.Font, value: 'Inter' },
      { name: '--text-heading-h1', kind: Kind.Size, value: '48px' }
    ]);
  });

  it('an effect style is a shadow', () => {
    const tokens = tokensOfPaste(made(styled(2, 'EFFECT', { name: 'Card', effects: [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.25 }, offset: { x: 0, y: 4 }, radius: 8, spread: 0 }] })));

    expect(tokens).toEqual([{ name: '--shadow-card', kind: Kind.Shadow, value: '0px 4px 8px rgba(0, 0, 0, 0.25)' }]);
  });

  it('a name cannot carry anything but a slug into the token', () => {
    const [token] = tokensOfPaste(made(styled(2, 'FILL', { name: '</style><script>x</script>{a}', fillPaints: [{ type: 'SOLID', color: { r: 0, g: 0, b: 1, a: 1 } }] })));

    expect(token!.name).toMatch(/^--color-[a-z0-9-]+$/);
  });

  it('the dashboard fixture holds colour styles', () => {
    const message = figmaMessage(readFileSync(new URL('./dashboard.fixture.html', import.meta.url), 'utf8'))!;

    expect(tokensOfPaste(message).some((token) => token.kind === Kind.Color)).toBe(true);
  });
});
