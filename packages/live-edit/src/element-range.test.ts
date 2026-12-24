import { describe, expect, it } from 'vitest';
import { elementRange } from './element-range';
import { literalText } from './literal-text';

const AT = { file: 'a.svelte', line: 1, col: 1 };

const closed = (text: string, start = 0) => {
  const range = elementRange(text, start);

  return range && text.slice(range.start, range.end);
};

describe('elementRange', () => {
  it('finds the outer closing tag past a nested tag of the same name', () => {
    expect(closed('<div>a<div>b</div>c</div>')).toBe('<div>a<div>b</div>c</div>');
  });

  it('is not thrown off by a self-closing tag of the same name', () => {
    expect(closed('<Box>a<Box />b</Box>')).toBe('<Box>a<Box />b</Box>');
  });

  it('is not thrown off by a void tag inside', () => {
    expect(closed('<p>a<br>b<img src="x">c</p>')).toBe('<p>a<br>b<img src="x">c</p>');
  });

  it('treats a self-closing element as having no content', () => {
    const range = elementRange('<Icon name="a" />', 0);

    expect(range && range.closeStart).toBe(range && range.openEnd + 1);
  });

  it('finds an element inside a React fragment', () => {
    const text = '<>\n  <h1>Hi</h1>\n</>';

    expect(closed(text, text.indexOf('<h1'))).toBe('<h1>Hi</h1>');
  });

  it('does not take a fragment for an element', () => {
    expect(elementRange('<>x</>', 0)).toBeNull();
  });

  it('ignores a closing tag written inside a comment', () => {
    expect(closed('<div>a<!-- </div> -->b</div>')).toBe('<div>a<!-- </div> -->b</div>');
  });

  it('ignores an opening tag written inside a comment', () => {
    expect(closed('<div>a<!-- <div> -->b</div>')).toBe('<div>a<!-- <div> -->b</div>');
  });
});

describe('literalText around tricky tags', () => {
  const rewrite = async (page: string, value: string, was: string) => {
    const out = await literalText(async () => page, AT, value, was);

    return out.ok ? out.changes[0].after : null;
  };

  it('rewrites text beside a self-closing tag of the same name', async () => {
    expect(await rewrite('<Box>Hello<Box />World</Box>\n', 'HelloWORLD', 'HelloWorld')).not.toBeNull();
  });

  it('never rewrites past a closing tag that sits in a comment', async () => {
    const page = '<div>Hello<!-- </div> -->World</div>\n';
    const after = await rewrite(page, 'HELLO', 'Hello');

    expect(after === null || after.endsWith('</div>\n')).toBe(true);
    expect(after === null || after.includes('World</div>')).toBe(true);
  });
});
