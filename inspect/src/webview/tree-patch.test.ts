import { describe, expect, it } from 'vitest';
import { diffTree } from '../../../packages/source-map/src/tree-patch.js';
import type { LayerNode } from '../messages';
import { TreeFollower } from './tree-patch';

const leaf = (name: string, text: string): LayerNode => ({ name, tag: 'p', display: 'block', direction: 'row', position: 'static', source: null, component: false, count: 1, instance: 0, children: [], seen: { display: 'block', visibility: 'visible', width: 1, height: 1, ariaHidden: false, text } });
const root = (...children: LayerNode[]): LayerNode[] => [{ ...leaf('html', ''), children }];

describe('TreeFollower', () => {
  it('rebuilds the page tree from a full tree and the patches that follow', () => {
    const first = root(leaf('a', '1'), leaf('b', 'x'));
    const second = root(leaf('a', '2'), leaf('b', 'x'));
    const follower = new TreeFollower();

    follower.full(first, 1);
    const next = follower.patch(diffTree(first, second), 2);

    expect(next).toEqual(second);
  });

  it('does not touch the tree it was given', () => {
    const first = root(leaf('a', '1'));
    const follower = new TreeFollower();
    follower.full(first, 1);

    follower.patch(diffTree(first, root(leaf('a', '2'))), 2);

    expect(first[0].children[0].seen?.text).toBe('1');
  });

  it('refuses a patch that skipped one, so the view asks for the whole tree', () => {
    const first = root(leaf('a', '1'));
    const follower = new TreeFollower();
    follower.full(first, 1);

    expect(follower.patch(diffTree(first, root(leaf('a', '2'))), 3)).toBeNull();
  });

  it('refuses a patch before any full tree', () => {
    expect(new TreeFollower().patch([], 1)).toBeNull();
  });
});
