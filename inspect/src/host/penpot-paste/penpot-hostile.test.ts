import { describe, expect, it } from 'vitest';
import { AddStyle } from '@feega/live-edit/add-node';
import { DesignTool } from '../design-tool';
import { designMarkup } from '../design-paste/emit';
import { penpotScene } from './penpot-scene';

const ROOT = '00000000-0000-0000-0000-000000000000';
const FIRST_BOARD = '94fc6210-d1e9-804c-8008-c1682f4ed665';
const SECOND_BOARD = '94fc6210-d1e9-804c-8008-c1682f4ed999';
const FILES = ['a.svelte', 'a.jsx', 'a.vue', 'a.astro', 'a.html'];
const HOSTILE_PATH = ['M0,0L10,10"/><script>alert(1)</script>', 'M0,0 L10,10 </svg><script>x</script>', 'M0,0L10,10Z" onload="x', 'M0,0L10,10`${x}`', 'M0,0L{1},2', 'javascript:alert(1)', 'M0,0L1e999,NaN', 'M0,0 Q'];
const HOSTILE_FAMILY = 'x"; } </style><script>alert(1)</script> {a} `${b}` \\ [c] */ <!--';
const HOSTILE_VALUE = '1;} </style><script>alert(1)</script>';

const leaf = (extra: Record<string, unknown>) => ({ text: 'Hello', fontFamily: 'Inter', fontSize: '14', fontWeight: '400', fontStyle: 'normal', lineHeight: '1.2', letterSpacing: '0', fills: [{ fillColor: '#111111', fillOpacity: 1 }], ...extra });
const content = (...leaves: object[]) => ({ type: 'root', children: [{ type: 'paragraph-set', children: [{ type: 'paragraph', textAlign: 'left', children: leaves }] }] });

function boardWith(id: string, name: string, child: Record<string, unknown>) {
  return {
    [id]: { id, type: 'frame', name, parentId: ROOT, x: 0, y: 0, width: 100, height: 40, shapes: ['child'] },
    child: { id: 'child', parentId: id, x: 0, y: 0, width: 10, height: 10, ...child }
  };
}

const fileOf = (objects: Record<string, unknown>) => ({ data: { pages: ['p'], pagesIndex: { p: { id: 'p', name: 'Page', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: Object.keys(objects) }, ...objects } } } } });

function written(child: Record<string, unknown>, file = 'a.svelte', style = AddStyle.Plain) {
  const scene = penpotScene(fileOf(boardWith(FIRST_BOARD, 'Card', child)), FIRST_BOARD)!;
  const out = designMarkup(scene.nodes, { file, style }, DesignTool.Penpot, scene.sheetId);

  return { markup: out?.markup ?? '', css: out?.sheet?.css ?? '', marker: out?.sheet?.marker ?? '' };
}

const text = (fontFamily: unknown, extra: Record<string, unknown> = {}) => ({ type: 'text', name: 'T', growType: 'auto-width', content: content(leaf({ fontFamily, ...extra })) });

describe('a hostile Penpot path', () => {
  it.each(HOSTILE_PATH)('writes nothing of %j', (content) => {
    const { markup } = written({ type: 'path', name: 'P', content, fills: [{ fillColor: '#0000ff', fillOpacity: 1 }] });

    expect(markup).not.toMatch(/<script|onload|javascript:|\$\{|`|<path/i);
  });

  it('keeps a path of commands and numbers, shifted into its own box', () => {
    const { markup } = written({ type: 'path', name: 'P', x: 5, y: 5, content: 'M5,5L15,15C10,12,7,11,5,10z', fills: [{ fillColor: '#0000ff', fillOpacity: 1 }] });

    expect(markup).toContain('d="M0,0L10,10C5,7,2,6,0,5z"');
  });

  it('keeps a path written with spaces and exponents', () => {
    const { markup } = written({ type: 'path', name: 'P', x: 0, y: 0, content: 'M 0,0 L 1e1,10 Z', fills: [{ fillColor: '#0000ff', fillOpacity: 1 }] });

    expect(markup).toMatch(/d="M[^"]*Z"/);
  });
});

describe.each(FILES)('a hostile Penpot text in %s', (file) => {
  const out = written({ ...text(HOSTILE_FAMILY, { fontWeight: HOSTILE_VALUE, lineHeight: HOSTILE_VALUE, fontSize: HOSTILE_VALUE, letterSpacing: HOSTILE_VALUE }), name: HOSTILE_FAMILY }, file);

  it('writes only known characters into a font name', () => {
    for (const family of out.css.matchAll(/font-family:\s*"([^"]*)"/g)) {
      expect(family[1]).toMatch(/^[\p{L}\p{N}\p{M} _.+()-]*$/u);
    }
    expect(out.css).not.toMatch(/<|`|\$\{|\\|\[|\]/);
  });

  it('writes a weight and a line height only as numbers', () => {
    expect(out.css).not.toMatch(/font-weight:\s*[^;\n]*[^\d;\s]/);
    expect(out.css).not.toMatch(/line-height:\s*[^;\n]*[^\d.;\s]/);
  });
});

describe('a Penpot weight', () => {
  const weightOf = (fontWeight: unknown, style = AddStyle.Plain) => written(text('Inter', { fontWeight }), 'a.svelte', style);

  it.each([['450', 'font-weight: 500'], ['700', 'font-weight: 700'], ['50', 'font-weight: 100'], ['1200', 'font-weight: 900'], [700, 'font-weight: 700']])('writes %j as a known step', (weight, declaration) => {
    expect(weightOf(weight).css).toContain(declaration);
  });

  it.each(['450', '600', '800', '1200'])('never becomes font-undefined in Tailwind (%s)', (weight) => {
    expect(weightOf(weight, AddStyle.Tailwind).markup).not.toContain('undefined');
  });

  it.each(['bold', '', '<b>', null])('leaves out the weight %j', (weight) => {
    expect(weightOf(weight).css).not.toContain('font-weight');
  });
});

describe('a Penpot line height', () => {
  it.each([['1.5', 'line-height: 1.5'], [1.25, 'line-height: 1.25']])('writes %j', (lineHeight, declaration) => {
    expect(written(text('Inter', { lineHeight })).css).toContain(declaration);
  });

  it.each([HOSTILE_VALUE, 'normal', '-3', '0'])('leaves out %j', (lineHeight) => {
    expect(written(text('Inter', { lineHeight })).css).not.toContain('line-height');
  });
});

describe('two Penpot boards with the same name', () => {
  const objects = { ...boardWith(FIRST_BOARD, 'Card', { type: 'rect', name: 'Chip', fills: [{ fillColor: '#ff0000', fillOpacity: 1 }] }) };
  const second = { [SECOND_BOARD]: { ...objects[FIRST_BOARD], id: SECOND_BOARD, shapes: ['other'] }, other: { id: 'other', type: 'rect', name: 'Chip', parentId: SECOND_BOARD, x: 0, y: 0, width: 10, height: 10, fills: [{ fillColor: '#00ff00', fillOpacity: 1 }] } };
  const file = fileOf({ ...objects, ...second });
  const pasted = (board: string) => {
    const scene = penpotScene(file, board)!;

    return designMarkup(scene.nodes, { file: 'a.svelte', style: AddStyle.Plain }, DesignTool.Penpot, scene.sheetId)!;
  };

  it('write sheets with different markers', () => {
    expect(pasted(FIRST_BOARD).sheet!.marker).not.toBe(pasted(SECOND_BOARD).sheet!.marker);
  });

  it('write classes that do not meet', () => {
    const classes = (board: string) => [...pasted(board).markup.matchAll(/class="([^"]+)"/g)].map((match) => match[1]);

    expect(classes(FIRST_BOARD)).toHaveLength(2);
    expect(classes(FIRST_BOARD).filter((name) => classes(SECOND_BOARD).includes(name))).toEqual([]);
  });

  it('keep the classes of a board the same each time it is pasted', () => {
    expect(pasted(FIRST_BOARD).markup).toBe(pasted(FIRST_BOARD).markup);
  });
});
