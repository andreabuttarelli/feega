import { describe, expect, it } from 'vitest';
import { tomlOf } from './toml';

describe('toml', () => {
  it('reads strings and multi-line strings and ignores tables', () => {
    const doc = tomlOf('name = "a"\nliteral = \'b\'\nbody = """\nline one\nline two\n"""\n[table]\nname = "x"\n');

    expect(doc).toEqual({ name: 'a', literal: 'b', body: 'line one\nline two' });
  });
});
