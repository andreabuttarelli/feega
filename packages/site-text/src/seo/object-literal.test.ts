import { describe, expect, it } from 'vitest';
import { literalAt, propOf, rawOf, stringOf, withProp } from './object-literal';

const parse = (text: string) => literalAt(text, text.indexOf('{'))!;

describe('object literals', () => {
  it('lists props with strings, commas and nested objects inside values', () => {
    const text = `const m = { title: 'a, b', og: { images: ['x'] }, "description": "d" };`;
    const literal = parse(text);

    expect(literal.props.map((prop) => prop.key)).toEqual(['title', 'og', 'description']);
    expect(rawOf(text, propOf(literal, 'og')!)).toBe("{ images: ['x'] }");
  });

  it('reads string values and refuses computed ones', () => {
    expect(stringOf(`'It\\'s'`)).toBe("It's");
    expect(stringOf('`a ${b}`')).toBeNull();
    expect(stringOf('name')).toBeNull();
  });

  it('adds a prop to a multi-line object with and without a trailing comma', () => {
    const plain = `x = {\n  title: 'a'\n}`;
    const trailing = `x = {\n  title: 'a',\n}`;

    expect(withProp(plain, parse(plain), `description: 'b'`, '  ')).toBe(`x = {\n  title: 'a',\n  description: 'b'\n}`);
    expect(withProp(trailing, parse(trailing), `description: 'b'`, '  ')).toBe(`x = {\n  title: 'a',\n  description: 'b',\n}`);
  });

  it('adds a prop inline and to an empty object', () => {
    const inline = `x = { title: 'a' }`;

    expect(withProp(inline, parse(inline), `description: 'b'`, '  ')).toBe(`x = { title: 'a', description: 'b' }`);
    expect(withProp('x = {}', parse('x = {}'), `title: 'b'`, '  ')).toBe(`x = { title: 'b' }`);
  });

  it('ignores braces inside strings and comments', () => {
    const text = `x = { a: '}', /* } */ b: 1 }`;

    expect(parse(text).props.map((prop) => prop.key)).toEqual(['a', 'b']);
  });
});
