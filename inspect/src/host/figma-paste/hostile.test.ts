import { describe, expect, it } from 'vitest';
import { AddStyle } from '@feega/live-edit/add-node';
import type { FigmaMessage, FigmaNode } from './clipboard';
import { figmaMarkup } from './markup';

const HOSTILE_TEXT = '</p><script>alert(1)</script>{alert(1)}`${x}` <!-- -->';
const HOSTILE_FAMILY = 'x"; } </style><script>alert(1)</script> {a} `${b}` */ <!--';
const HOSTILE_NAME = '*/ </style><script>x</script> --> {x} " onload="x';
const HOSTILE_NUMBER = '"/><script>alert(1)</script>';
const FILES = ['a.svelte', 'a.jsx', 'a.tsx', 'a.vue', 'a.astro', 'a.html'];
const GUID = (localID: number) => ({ sessionID: 0, localID });
const child = (of: number, position: string) => ({ parentIndex: { guid: GUID(of), position } });

function message(pasteID: unknown): FigmaMessage {
  const color = { r: 1, g: 0, b: 0, a: 1 };
  const nodes = [
    { guid: GUID(1), type: 'CANVAS' },
    { guid: GUID(2), type: 'FRAME', name: HOSTILE_NAME, size: { x: HOSTILE_NUMBER, y: 10 }, fillPaints: [{ type: 'SOLID', color }], cornerRadius: HOSTILE_NUMBER, stackMode: 'HORIZONTAL', stackSpacing: HOSTILE_NUMBER, ...child(1, 'a') },
    { guid: GUID(3), type: 'TEXT', name: HOSTILE_NAME, size: { x: 10, y: 10 }, textData: { characters: HOSTILE_TEXT }, fontName: { family: HOSTILE_FAMILY, style: HOSTILE_NAME }, fontSize: HOSTILE_NUMBER, lineHeight: { value: HOSTILE_NUMBER, units: 'PIXELS' }, letterSpacing: { value: HOSTILE_NUMBER, units: 'PIXELS' }, opacity: HOSTILE_NUMBER, fillPaints: [{ type: 'SOLID', color }], ...child(2, 'a') },
    { guid: GUID(4), type: 'ELLIPSE', name: HOSTILE_NAME, size: { x: 10, y: 10 }, arcData: { startingAngle: HOSTILE_NUMBER, endingAngle: HOSTILE_NUMBER, innerRadius: HOSTILE_NUMBER }, strokeWeight: HOSTILE_NUMBER, strokePaints: [{ type: 'SOLID', color }], ...child(2, 'b') }
  ] as unknown as FigmaNode[];

  return { meta: { pasteID } as FigmaMessage['meta'], nodes, blobs: [] };
}

const written = (file: string, style: AddStyle, pasteID: unknown = 7) => {
  const out = figmaMarkup(message(pasteID), { file, style })!;

  return { markup: out.markup, css: out.sheet?.css ?? '', marker: out.sheet?.marker ?? '' };
};

describe.each(FILES.flatMap((file) => [AddStyle.Plain, AddStyle.Tailwind].map((style) => [file, style] as const)))('a hostile design paste into %s (%s)', (file, style) => {
  const { markup, css } = written(file, style);

  it('writes no tag, expression or script the paste did not draw', () => {
    expect(markup).not.toMatch(/<script|<\/style|<!--|javascript:|\son(load|error)\s*=/i);
    expect(markup.replace(/<\/?(div|p|svg|path|defs|linearGradient|radialGradient|stop)\b/g, '')).not.toContain('<');
    expect(markup).not.toMatch(/`|\$\{|\{/);
  });

  it('keeps every attribute value to known characters', () => {
    const values = [...markup.matchAll(/="([^"]*)"/g)].map((m) => m[1]);

    expect(values.length).toBeGreaterThan(0);
    for (const value of values) {
      expect(value).toMatch(/^[A-Za-z0-9_\-[\]#%.,:'()/ ]*$/);
    }
  });

  it('writes no way out of the style block', () => {
    expect(css).not.toMatch(/<|`|\$\{/);
    expect(css.match(/\*\//g)?.length ?? 0).toBeLessThanOrEqual(1);
    for (const family of css.matchAll(/font-family:\s*"([^"]*)"/g)) {
      expect(family[1]).toMatch(/^[\p{L}\p{N}\p{M} _.+()-]*$/u);
    }
  });
});

describe('the sheet marker', () => {
  it('holds only the digits and letters of the paste id', () => {
    const { marker, css } = written('a.svelte', AddStyle.Plain, '*/</style><script>alert(1)</script>/*');

    expect(marker).toMatch(/^feega-figma-[A-Za-z0-9]+$/);
    expect(css.split('\n')[0]).toBe(`/* ${marker} */`);
  });
});
