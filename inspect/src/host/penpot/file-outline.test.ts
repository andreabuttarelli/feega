import { describe, expect, it } from 'vitest';
import { boardOf, boardsOf } from './file-outline';
import CHECKBOX_FILE from '../penpot-paste/penpot-checkbox.fixture.json';

const ROOT = '00000000-0000-0000-0000-000000000000';
const PAGE = 'p1';
const CHECKBOX_BOARD = '94fc6210-d1e9-804c-8008-c1682f4ed665';

const FILE = {
  id: 'f1',
  name: 'Kit',
  data: {
    pages: [PAGE],
    pagesIndex: {
      [PAGE]: {
        id: PAGE,
        name: 'Components',
        objects: {
          [ROOT]: { id: ROOT, type: 'frame', name: 'Root Frame', parentId: ROOT, shapes: ['b1', 'b2'] },
          b1: { id: 'b1', type: 'frame', name: 'Instance / Checkbox', parentId: ROOT, x: 0, y: 0, width: 120, height: 24, layout: 'flex', layoutFlexDir: 'row', layoutGap: { rowGap: 0, columnGap: 8 }, componentId: 'c1', fills: [{ fillColor: '#FFFFFF', fillOpacity: 1 }], shapes: ['label', 'box'] },
          box: { id: 'box', type: 'rect', name: 'Box', parentId: 'b1', x: 0, y: 4, width: 16, height: 16, r1: 4, strokes: [{ strokeColor: '#333333', strokeWidth: 1 }] },
          label: { id: 'label', type: 'text', name: 'Label', parentId: 'b1', x: 24, y: 0, width: 96, height: 24, content: { type: 'root', children: [{ type: 'paragraph-set', children: [{ type: 'paragraph', children: [{ text: 'Accetto', fontFamily: 'Inter', fontSize: '14' }] }] }] } },
          b2: { id: 'b2', type: 'frame', name: 'Empty', parentId: ROOT, x: 200, y: 0, width: 10, height: 10, hidden: true, shapes: [] }
        }
      }
    }
  }
};

describe('Penpot file outline', () => {
  it('lists the boards of each page', () => {
    expect(boardsOf(FILE)).toEqual({ name: 'Kit', pages: [{ id: PAGE, name: 'Components', boards: [{ id: 'b1', name: 'Instance / Checkbox' }, { id: 'b2', name: 'Empty' }] }] });
  });

  it('gives the tree of a board with layout, look and text', () => {
    expect(boardOf(FILE, 'b1')).toEqual({
      id: 'b1',
      name: 'Instance / Checkbox',
      type: 'frame',
      box: { x: 0, y: 0, width: 120, height: 24 },
      layout: { kind: 'flex', direction: 'row', gap: { rowGap: 0, columnGap: 8 } },
      component: true,
      fills: ['#FFFFFF'],
      children: [
        { id: 'box', name: 'Box', type: 'rect', box: { x: 0, y: 4, width: 16, height: 16 }, radius: [4], strokes: [{ color: '#333333', width: 1 }] },
        { id: 'label', name: 'Label', type: 'text', box: { x: 24, y: 0, width: 96, height: 24 }, text: 'Accetto', font: { family: 'Inter', size: '14' } }
      ]
    });
  });

  it('marks hidden shapes and finds no board that is not there', () => {
    expect(boardOf(FILE, 'b2')).toMatchObject({ hidden: true });
    expect(boardOf(FILE, 'nope')).toBeNull();
    expect(boardsOf({})).toEqual({ name: '', pages: [] });
  });

  it('gives a path of a real Penpot file the box of its bounds', () => {
    const icon = boardOf(CHECKBOX_FILE, CHECKBOX_BOARD)!.children![0].children![0];

    expect(icon.children!.find((shape) => shape.type === 'path')!.box).toEqual({ x: 1693.1850925683975, y: 2463.6866549551487, width: 16.254814863204956, height: 11.877366155385971 });
  });
});
