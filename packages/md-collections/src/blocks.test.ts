import { describe, expect, it } from 'vitest';
import { BlockKind, blocksOf, joinBlocks, textOf, withKind, withText } from './blocks';

const POST = `
# Title

Intro with **bold** and a [link](https://x.dev).
Second line of the same paragraph.

## Section

- one
- two
  - nested

1. first
2. second

> quoted
> more

\`\`\`ts
const a = 1;

const b = 2;
\`\`\`

![alt text](/img/a.png)

import Chart from '../Chart.astro';

<Callout type="warn">

Inside **the callout**

</Callout>

| a | b |
|---|---|
| 1 | 2 |

---

Last paragraph.
`;

describe('blocksOf', () => {
  it('splits the body by kind', () => {
    const kinds = blocksOf(POST).blocks.map((b) => b.kind);

    expect(kinds).toEqual([
      BlockKind.Heading,
      BlockKind.Paragraph,
      BlockKind.Heading,
      BlockKind.List,
      BlockKind.List,
      BlockKind.Quote,
      BlockKind.Code,
      BlockKind.Image,
      BlockKind.Locked,
      BlockKind.Locked,
      BlockKind.Locked,
      BlockKind.Rule,
      BlockKind.Paragraph
    ]);
  });

  it('keeps a component with blank lines inside as one locked block', () => {
    const locked = blocksOf(POST).blocks.filter((b) => b.kind === BlockKind.Locked);

    expect(locked[1].source).toBe('<Callout type="warn">\n\nInside **the callout**\n\n</Callout>');
  });

  it('keeps code with blank lines in one block', () => {
    expect(blocksOf(POST).blocks.find((b) => b.kind === BlockKind.Code)!.source).toContain('const a = 1;\n\nconst b = 2;');
  });

  it('joins back to the exact same text', () => {
    expect(joinBlocks(blocksOf(POST))).toBe(POST);
  });

  it('round-trips awkward input byte for byte', () => {
    const odd = '\n\n\nText\n\n\n\n<div>\nraw html\n</div>\nafter\n\n<!-- c -->\n\nno trailing newline';

    expect(joinBlocks(blocksOf(odd))).toBe(odd);
  });
});

describe('editing a block', () => {
  const blocks = () => blocksOf(POST).blocks;

  it('reads the editable text without markers', () => {
    expect(textOf(blocks()[0])).toBe('Title');
    expect(textOf(blocks()[5])).toBe('quoted\nmore');
  });

  it('writes a heading back with its marker', () => {
    expect(withText(blocks()[2], 'Renamed').source).toBe('## Renamed');
  });

  it('writes a quote with a marker on every line', () => {
    expect(withText(blocks()[5], 'a\nb').source).toBe('> a\n> b');
  });

  it('turns a paragraph into a heading and back', () => {
    const heading = withKind(blocks()[1], BlockKind.Heading, 3);

    expect(heading.source.startsWith('### Intro with')).toBe(true);
    expect(textOf(withKind(heading, BlockKind.Paragraph))).toContain('Intro with');
  });

  it('converts between paragraph, list and quote', () => {
    const quote = withKind(blocks()[1], BlockKind.Quote);
    const list = withKind(quote, BlockKind.List);

    expect(quote.source).toBe('> Intro with **bold** and a [link](https://x.dev).\n> Second line of the same paragraph.');
    expect(list.source).toBe('- Intro with **bold** and a [link](https://x.dev).\n- Second line of the same paragraph.');
    expect(withKind(list, BlockKind.Paragraph).source).toBe('Intro with **bold** and a [link](https://x.dev).\nSecond line of the same paragraph.');
  });

  it('only the edited block changes in the joined text', () => {
    const doc = blocksOf(POST);
    doc.blocks[0] = withText(doc.blocks[0], 'Other');

    expect(joinBlocks(doc)).toBe(POST.replace('# Title', '# Other'));
  });
});
