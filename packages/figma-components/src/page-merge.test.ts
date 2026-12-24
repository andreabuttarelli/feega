import { describe, expect, it } from 'vitest';
import type { FigmaFile, FigmaNode } from './figma-file';
import { frame, row, solid, text } from './fixtures';
import { literalOf, type PageNode } from './page-tree';
import { readScreen } from './page-read';
import { screensOf } from './screens';

const label = (id: string, characters: string, size = 16): FigmaNode => text(id, characters, { style: { fontFamily: 'Inter', fontWeight: 400, fontSize: size, lineHeightPx: size + 4 }, fills: [solid('#111111')] });

const page = (id: string, name: string, width: number, body: FigmaNode[]): FigmaNode => ({
  ...frame(id, name, { layoutMode: 'VERTICAL', itemSpacing: 16, layoutSizingHorizontal: 'FIXED', absoluteBoundingBox: { x: 0, y: 0, width, height: 900 } }),
  children: body
});

const desktop = () =>
  page('1:1', 'Home Desktop', 1440, [
    { ...row('2:1', 'Header'), children: [label('2:2', 'northwind', 18), { ...row('2:3', 'Nav'), children: [label('2:4', 'Product')] }] },
    { ...row('3:1', 'Hero', { itemSpacing: 48 }), children: [label('3:2', 'Design in your codebase', 56), label('3:3', 'Ship faster', 18)] }
  ]);

const phone = () =>
  page('4:1', 'Home Phone', 390, [
    { ...row('5:1', 'Header'), children: [label('5:2', 'northwind', 18), { ...frame('5:3', 'Menu button', { layoutMode: 'HORIZONTAL' }), children: [label('5:4', 'Menu')] }] },
    { ...frame('6:1', 'Hero', { layoutMode: 'VERTICAL', itemSpacing: 16 }), children: [label('6:2', 'Design in your codebase', 36), label('6:3', 'Ship faster', 18)] }
  ]);

const read = (...frames: FigmaNode[]) => {
  const file: FigmaFile = { document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: frames }] } };

  return readScreen(file, screensOf(file)[0]!, {}, {});
};

const find = (node: PageNode, name: string): PageNode => (node.name === name ? node : node.children.map((child) => find(child, name)).find(Boolean)!);

describe('one screen in two sizes', () => {
  it('merges by layer name and keeps the differences as phone rules', () => {
    const { root, classes } = read(desktop(), phone());
    const hero = find(root, 'Hero');
    const title = find(root, 'Design in your codebase');

    expect(classes).toEqual(['desktop', 'phone']);
    expect(literalOf(hero.decls, 'flex-direction')).toBe('row');
    expect(literalOf(hero.media.phone ?? [], 'flex-direction')).toBe('column');
    expect(literalOf(title.media.phone ?? [], 'font-size')).toBe('36px');
  });

  it('hides what only the larger frame has and shows what only the phone has', () => {
    const { root } = read(desktop(), phone());

    expect(literalOf(find(root, 'Nav').media.phone ?? [], 'display')).toBe('none');
    const menu = find(root, 'Menu button');
    expect(literalOf(menu.decls, 'display')).toBe('none');
    expect(literalOf(menu.media.phone ?? [], 'display')).toBe('flex');
  });

  it('uses the desktop frame alone and says so when the layers do not match', () => {
    const stranger = page('7:1', 'Home Phone', 390, [{ ...row('8:1', 'Splash'), children: [label('8:2', 'Hi')] }]);
    const { root, classes, warnings } = read(desktop(), stranger);

    expect(classes).toEqual(['desktop']);
    expect(root.children.map((child) => child.name)).toEqual(['Header', 'Main']);
    expect(warnings).toContain('Home: the phone frame does not match the desktop frame (layer names differ), only desktop is used');
  });

  it('says when the text differs and keeps the desktop one', () => {
    const shorter = phone();
    shorter.children![1]!.children![1] = label('6:3', 'Faster', 18);
    const { warnings } = read(desktop(), shorter);

    expect(warnings.some((warning) => warning.includes('"Ship faster" has other text on phone'))).toBe(true);
  });
});
