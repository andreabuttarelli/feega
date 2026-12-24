import { describe, expect, it } from 'vitest';
import type { FigmaFile, FigmaNode } from './figma-file';
import { frame, row, solid, text } from './fixtures';
import { PageKind, literalOf, type PageNode } from './page-tree';
import { readScreen } from './page-read';
import { screensOf } from './screens';

const label = (id: string, characters: string, size = 16, name?: string): FigmaNode => ({ ...text(id, characters, { style: { fontFamily: 'Inter', fontWeight: 400, fontSize: size, lineHeightPx: size + 4 }, fills: [solid('#111111')] }), ...(name && { name }) });

const column = (id: string, name: string, extra: Partial<FigmaNode> = {}): FigmaNode => frame(id, name, { layoutMode: 'VERTICAL', itemSpacing: 16, ...extra });

const landing = (): FigmaNode => ({
  ...column('1:1', 'Home / Desktop', { absoluteBoundingBox: { x: 0, y: 0, width: 1440, height: 900 }, layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'FIXED' }),
  children: [
    { ...row('2:1', 'Header'), children: [label('2:2', 'northwind', 18), { ...row('2:3', 'Nav'), children: [label('2:4', 'Product'), label('2:5', 'Pricing')] }] },
    { ...column('3:1', 'Hero', { layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'FIXED', absoluteBoundingBox: { x: 0, y: 0, width: 1200, height: 400 } }), children: [label('3:2', 'Design in your codebase', 56), label('3:3', 'Ship faster', 18), { ...row('3:4', 'Button', { fills: [solid('#1d4ed8')] }), children: [label('3:5', 'Get started', 14)] }] },
    { ...frame('4:1', 'Frame 12', { fills: [{ type: 'IMAGE', imageRef: 'abc123' }], layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'FIXED', absoluteBoundingBox: { x: 0, y: 0, width: 600, height: 300 } }) },
    { ...row('5:1', 'Footer'), children: [label('5:2', '© 2026')] }
  ]
});

const fileOf = (...frames: FigmaNode[]): FigmaFile => ({ document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: frames }] } });

const read = (frames: FigmaNode[] = [landing()], images = { abc123: '/figma/abc123.png' }) => {
  const file = fileOf(...frames);

  return readScreen(file, screensOf(file)[0]!, {}, images);
};

const find = (node: PageNode, name: string): PageNode | undefined => (node.name === name ? node : node.children.map((child) => find(child, name)).find(Boolean));

describe('a Figma frame read as a page', () => {
  it('spaces a space-between container by its alignment, not its stored gap', () => {
    const spread = { ...row('5:1', 'Footer', { itemSpacing: 12, primaryAxisAlignItems: 'SPACE_BETWEEN' }), children: [label('5:2', '© 2026')] };
    const { root } = read([{ ...landing(), children: [spread] }]);

    expect(literalOf(find(root, 'Footer')!.decls, 'gap')).toBeUndefined();
    expect(literalOf(find(root, 'Footer')!.decls, 'justify-content')).toBe('space-between');
  });

  it('uses landmarks, a main and headings', () => {
    const { root } = read();

    expect(root.children.map((child) => child.tag)).toEqual(['header', 'main', 'footer']);
    expect(find(root, 'Design in your codebase')!.tag).toBe('h1');
    expect(find(root, 'Ship faster')!.tag).toBe('p');
  });

  it('turns nav texts into links and button text into a span', () => {
    const { root } = read();

    expect(find(root, 'Product')!.tag).toBe('a');
    expect(find(root, 'Button')!.tag).toBe('button');
    expect(find(root, 'Get started')!.tag).toBe('span');
  });

  it('makes an image fill without children an img with its file', () => {
    const image = find(read().root, 'Frame 12')!;

    expect([image.kind, image.tag, image.src]).toEqual([PageKind.Image, 'img', '/figma/abc123.png']);
    expect(literalOf(image.decls, 'background-image')).toBeUndefined();
  });

  it('lets a fixed width give way and a fixed height become a minimum', () => {
    const hero = find(read().root, 'Hero')!;

    expect([literalOf(hero.decls, 'width'), literalOf(hero.decls, 'max-width'), literalOf(hero.decls, 'min-height')]).toEqual(['100%', '1200px', '400px']);
    expect(literalOf(hero.decls, 'height')).toBeUndefined();
  });

  it('keeps the root flexible and has no absolute positions under auto layout', () => {
    const { root } = read();

    expect([literalOf(root.decls, 'width'), literalOf(root.decls, 'min-height')]).toEqual(['100%', '900px']);
    expect(JSON.stringify(root)).not.toContain('absolute');
  });

  it('warns once about layers that kept their default name', () => {
    const { warnings } = read();

    expect(warnings.filter((warning) => warning.includes('default name'))).toEqual(['Home: 1 layer kept its default name (Frame 12), rename it in Figma']);
  });
});
