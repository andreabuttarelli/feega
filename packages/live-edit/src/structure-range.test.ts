import { describe, expect, it } from 'vitest';
import { structure, StructureOp } from './structure';

const read = (text: string) => async () => text;

const deleted = async (page: string, line: number, col: number) => {
  const out = await structure(read(page), { op: StructureOp.Delete, at: { file: 'a.html', line, col } });

  return out.ok ? out.changes[0].after : out.reason;
};

describe('structure ranges around comments and void tags', () => {
  it('deletes the outer element when a comment holds its closing tag', async () => {
    const page = '<div>\n  <!-- </div> -->\n  <p>Hi</p>\n</div>\n';

    expect(await deleted(page, 1, 1)).toBe('');
  });

  it('deletes an img that is not written as self-closing', async () => {
    const page = '<div>\n  <img src="x.png">\n</div>\n';

    expect(await deleted(page, 2, 3)).toBe('<div>\n</div>\n');
  });
});
