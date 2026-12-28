import { describe, expect, it } from 'vitest';
import { boardDocOf, diagramBlocks, shownText } from './diagram-doc';

const FILE = '# Plan\n\n```mermaid\nflowchart LR\n  A-->B\n```\n\ntext\n\n```mermaid\nflowchart TD\n  C-->D\n```\n\n```ts\nconst a = 1;\n```\n';

describe('the diagrams of a Markdown file', () => {
  it('finds each mermaid block and no other code', () => {
    expect(diagramBlocks(FILE)).toEqual(['```mermaid\nflowchart LR\n  A-->B\n```', '```mermaid\nflowchart TD\n  C-->D\n```']);
  });

  it('shows one block when asked, the whole file otherwise', () => {
    expect(shownText(FILE, 1)).toContain('C-->D');
    expect(shownText(FILE, 1)).not.toContain('A-->B');
    expect(shownText(FILE, null)).toBe(FILE);
    expect(shownText(FILE, 9)).toBe(FILE);
  });

  it('puts a diagram on a board as a doc', () => {
    expect(boardDocOf('flowchart LR\n A-->B')).toEqual({ kind: 'doc', content: '# Diagram\n\n```mermaid\nflowchart LR\n A-->B\n```\n' });
  });
});
