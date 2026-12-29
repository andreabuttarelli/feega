import { describe, expect, it } from 'vitest';
import { docOfBoxes } from './page-read';
import { literalOf, type PageNode } from './page-tree';
import { WidthClass } from './screens';
import { NodeKind, type BoxNode, type Decl } from './tree';

const decls = (all: Record<string, string>): Decl[] => Object.entries(all).map(([property, literal]) => [property, { literal }]);
const text = (name: string) => ({ kind: NodeKind.Text as const, name, decls: decls({ 'white-space': 'pre' }), text: name });
const box = (name: string, all: Record<string, string>, children: BoxNode['children']): BoxNode => ({ kind: NodeKind.Box, name, decls: decls(all), children });

const card = (name: string) => box(name, { display: 'flex', 'flex-direction': 'column', width: '344px', 'flex-shrink': '0' }, [text(`${name} price`)]);
const screen = box('Pricing', { display: 'flex', 'flex-direction': 'column' }, [box('Plans', { display: 'flex', gap: '24px' }, [card('Weekly'), card('Twice')])]);

const plans = (): PageNode => {
  const find = (node: PageNode): PageNode | undefined => (node.name === 'Plans' ? node : node.children.map(find).find(Boolean));

  return find(docOfBoxes('Pricing', 'pricing', [{ widthClass: WidthClass.Desktop, root: screen }], []).root)!;
};

describe('a drawn row on a page', () => {
  it('keeps the fixed width of each card, never wider than the screen', () => {
    for (const each of plans().children) {
      expect([literalOf(each.decls, 'width'), literalOf(each.decls, 'max-width')]).toEqual(['344px', '100%']);
    }
  });

  it('wraps when the screen is narrow', () => {
    expect([literalOf(plans().decls, 'flex-wrap'), literalOf(plans().decls, 'max-width')]).toEqual(['wrap', '100%']);
  });

  it('keeps line breaks but lets long lines wrap', () => {
    expect(literalOf(plans().children[0]!.children[0]!.decls, 'white-space')).toBe('pre-wrap');
  });
});
