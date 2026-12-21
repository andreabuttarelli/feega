import { describe, expect, it } from 'vitest';
import { markdown, markdownParts } from './ai-markdown';

const REPLY = ['# Plan', '', 'First **paragraph** with `code`.', '', '```ts', 'const a = 1;', '', 'const b = 2;', '```', '', '- one', '- two', '', '| a | b |', '| - | - |', '| 1 | 2 |', '', 'Last words'].join('\n');

const prefixes = (text: string): string[] => Array.from({ length: text.length }, (_, at) => text.slice(0, at + 1));

describe('the streaming chat markdown', () => {
  it('renders the same page as rendering the whole text at once', () => {
    for (const text of prefixes(REPLY)) {
      const { stable, tail } = markdownParts(text);

      expect(stable.join('') + tail).toBe(markdown(text));
    }
  });

  it('keeps every finished block unchanged while the next one grows', () => {
    let seen: string[] = [];
    for (const text of prefixes(REPLY)) {
      const { stable } = markdownParts(text);

      expect(stable.slice(0, seen.length)).toEqual(seen);
      seen = stable;
    }
  });

  it('keeps a code fence with a blank line inside as one live block', () => {
    const { stable, tail } = markdownParts('Intro\n\n```ts\nconst a = 1;\n\nconst b');

    expect(stable).toEqual(['<p>Intro</p>']);
    expect(tail).toContain('const a = 1;\n\nconst b');
    expect(tail).toContain('<pre>');
  });

  it('keeps a table whole in the live tail until a blank line closes it', () => {
    const { stable, tail } = markdownParts('| a | b |\n| - | - |\n| 1 | 2 |\n| 3');

    expect(stable).toEqual([]);
    expect(tail).toContain('<table>');
    expect(tail).toContain('<td>3</td>');
  });

  it('has an empty tail once the text ends on a blank line', () => {
    const { stable, tail } = markdownParts('One\n\nTwo\n\n');

    expect(stable).toEqual(['<p>One</p>', '<p>Two</p>']);
    expect(tail).toBe('');
  });
});
