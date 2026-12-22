import { describe, expect, it } from 'vitest';
import { injectSource } from '../../source-map/src/inject';
import { readTree, type Row, type Tree } from './frame-tree';

const FILE = '.feega/boards/launch/post.tsx';

const rowsOf = (code: string): Row[] => {
  const tree = readTree(code, FILE);
  expect(tree.ok).toBe(true);

  return (tree as Extract<Tree, { ok: true }>).rows;
};

const flat = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...flat(row.children)]);

const POSTER = `export default function Poster() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <h1 className="hero-title">Headline</h1>
      <p aria-label="Support">One line</p>
      <img alt="Cover" src="/a.png" />
    </div>
  );
}
`;

describe('source to tree', () => {
  it('names every element like the page editor Layers does', () => {
    const [root] = rowsOf(POSTER);

    expect(root).toMatchObject({ name: 'Stack', tag: 'div', display: 'flex', direction: 'column', position: 'relative', component: false, count: 1, instance: 0 });
    expect(root.children.map((row) => [row.name, row.tag])).toEqual([
      ['Headline', 'h1'],
      ['One line', 'p'],
      ['Cover', 'img']
    ]);
  });

  it('gives each row the position the dev plugin stamps on the DOM', () => {
    const stamped = [...injectSource(POSTER, FILE)!.matchAll(/data-feega-src="([^"]+)"/g)].map((one) => one[1]);
    const read = flat(rowsOf(POSTER)).map((row) => `${row.source!.file}:${row.source!.line}:${row.source!.col}`);

    expect(read.sort()).toEqual(stamped.sort());
  });

  it('names a plain div from its class or its layout', () => {
    const rows = flat(rowsOf(`export default () => <div className="card p-4"><div id="hero-image" /><div style={{ display: 'grid' }} /><div /></div>;`));

    expect(rows.map((row) => row.name)).toEqual(['Card', 'Hero image', 'Grid', 'Frame']);
  });

  it('uses the text of a string expression as the label', () => {
    const [root] = rowsOf(`export default () => <h2>{'Launch day'}</h2>;`);

    expect(root.name).toBe('Launch day');
  });

  it('draws a component used in the same file where it is used', () => {
    const rows = rowsOf(`function Tag() {
  return <span>New</span>;
}

export default function Poster() {
  return (
    <section>
      <Tag />
    </section>
  );
}
`);

    expect(rows).toHaveLength(1);
    expect(rows[0].children.map((row) => [row.name, row.source!.line])).toEqual([['New', 2]]);
  });

  it('keeps what a fragment, a condition and a loop render', () => {
    const rows = rowsOf(`export default function Poster({ on, items }) {
  return (
    <>
      {on && <aside>Side</aside>}
      <ul>{items.map((item) => <li key={item}>Item</li>)}</ul>
    </>
  );
}
`);

    expect(rows.map((row) => row.name)).toEqual(['Aside', 'List']);
    expect(rows[1].children.map((row) => row.name)).toEqual(['Item']);
  });

  it('skips a component it cannot read and keeps its children', () => {
    const rows = rowsOf(`import { Card } from './card';

export default () => <main><Card><b>Inside</b></Card></main>;
`);

    expect(rows[0].children.map((row) => row.name)).toEqual(['B']);
  });

  it('shows an icon component as a vector', () => {
    const [root] = rowsOf(`import { Star } from 'lucide-react';

export default () => <div><Star /></div>;
`);

    expect(root.children.map((row) => [row.name, row.tag])).toEqual([['Vector', 'svg']]);
  });

  it('reports a broken file instead of a half tree', () => {
    const tree = readTree(`export default function Poster() { return <div><h1>Oops</div>; }`, FILE);

    expect(tree.ok).toBe(false);
    expect(tree.ok === false && tree.reason).not.toBe('');
  });

  it('returns no rows for a file without elements', () => {
    expect(rowsOf(`export const answer = 42;\n`)).toEqual([]);
  });
});

describe('named export', () => {
  const CARD = `export const Button = ({ label }) => <button className="btn">{label}</button>;
export const Card = () => <section><h2>Title</h2></section>;
`;

  it('reads the tree of the export a component item points at', () => {
    const tree = readTree(CARD, 'src/Card.tsx', 'Card');

    expect(tree.ok && flat(tree.rows).map((row) => row.tag)).toEqual(['section', 'h2']);
  });

  it('reads the default export when no name is given', () => {
    const tree = readTree(`export default function A() { return <p>x</p>; }`, 'src/A.tsx', '');

    expect(tree.ok && tree.rows.map((row) => row.tag)).toEqual(['p']);
  });
});

