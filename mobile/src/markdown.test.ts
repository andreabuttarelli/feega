import { describe, expect, it } from 'vitest';
import { BlockKind, InlineKind, parseMarkdown } from './markdown';

const text = (value: string) => ({ kind: InlineKind.Text, text: value });

describe('parseMarkdown', () => {
  it('turns backticks into inline code', () => {
    expect(parseMarkdown('`hello.txt` was removed')).toEqual([
      { kind: BlockKind.Paragraph, inlines: [{ kind: InlineKind.Code, text: 'hello.txt' }, text(' was removed')] }
    ]);
  });

  it('reads bold and italic', () => {
    expect(parseMarkdown('a **b** and *c*')).toEqual([
      {
        kind: BlockKind.Paragraph,
        inlines: [text('a '), { kind: InlineKind.Bold, text: 'b' }, text(' and '), { kind: InlineKind.Italic, text: 'c' }]
      }
    ]);
  });

  it('reads links', () => {
    expect(parseMarkdown('see [docs](https://feega.app)')).toEqual([
      { kind: BlockKind.Paragraph, inlines: [text('see '), { kind: InlineKind.Link, text: 'docs', url: 'https://feega.app' }] }
    ]);
  });

  it('splits paragraphs on blank lines', () => {
    expect(parseMarkdown('one\n\ntwo')).toHaveLength(2);
  });

  it('reads bullet and numbered lists', () => {
    expect(parseMarkdown('- a\n- b\n\n1. c\n2. d')).toEqual([
      { kind: BlockKind.List, ordered: false, items: [[text('a')], [text('b')]] },
      { kind: BlockKind.List, ordered: true, items: [[text('c')], [text('d')]] }
    ]);
  });

  it('keeps a fenced code block verbatim', () => {
    expect(parseMarkdown('```ts\nconst a = `x`;\n\nb\n```')).toEqual([{ kind: BlockKind.Code, language: 'ts', text: 'const a = `x`;\n\nb' }]);
  });

  it('closes an unfinished code block while streaming', () => {
    expect(parseMarkdown('```\nlet a')).toEqual([{ kind: BlockKind.Code, language: '', text: 'let a' }]);
  });

  it('reads headings', () => {
    expect(parseMarkdown('## Title')).toEqual([{ kind: BlockKind.Heading, level: 2, inlines: [text('Title')] }]);
  });

  it('reads tables', () => {
    expect(parseMarkdown('| a | b |\n| - | - |\n| 1 | `2` |')).toEqual([
      {
        kind: BlockKind.Table,
        head: [[text('a')], [text('b')]],
        rows: [[[text('1')], [{ kind: InlineKind.Code, text: '2' }]]]
      }
    ]);
  });

  it('leaves unmatched markers as text', () => {
    expect(parseMarkdown('2 * 3 and `open')).toEqual([{ kind: BlockKind.Paragraph, inlines: [text('2 * 3 and `open')] }]);
  });

  it('reads a quote of several lines as one block', () => {
    expect(parseMarkdown('> one\n> two **bold**\n\nafter')).toEqual([
      { kind: BlockKind.Quote, inlines: [text('one\ntwo '), { kind: InlineKind.Bold, text: 'bold' }] },
      { kind: BlockKind.Paragraph, inlines: [text('after')] }
    ]);
  });

  it('reads a rule between paragraphs', () => {
    expect(parseMarkdown('a\n\n---\n\nb')).toEqual([
      { kind: BlockKind.Paragraph, inlines: [text('a')] },
      { kind: BlockKind.Rule },
      { kind: BlockKind.Paragraph, inlines: [text('b')] }
    ]);
    expect(parseMarkdown('***')).toEqual([{ kind: BlockKind.Rule }]);
  });

  it('does not take a list dash or a table rule for a rule', () => {
    expect(parseMarkdown('- one')).toEqual([{ kind: BlockKind.List, ordered: false, items: [[text('one')]] }]);
  });
});
