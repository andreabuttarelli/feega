import { describe, expect, it } from 'vitest';
import { quotedFont } from './font-css';

describe('quotedFont', () => {
  it('wraps a plain font name in single quotes', () => {
    expect(quotedFont('Inter')).toBe("'Inter'");
  });

  it('escapes backslashes, quotes, and newlines', () => {
    expect(quotedFont("a'b\"c\\d\ne\rf")).toBe("'a\\'b\\\"c\\\\d\\a e\\d f'");
  });
});
