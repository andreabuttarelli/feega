import { describe, expect, it } from 'vitest';
import { parseEnv, withEnv } from './env-text';

describe('env-text', () => {
  it('round trips plain values, spaces, hashes, quotes and equals signs', () => {
    const vars = [
      { key: 'PLAIN', value: 'abc123' },
      { key: 'SPACES', value: 'hello world' },
      { key: 'HASH', value: 'a # not comment' },
      { key: 'DOUBLE', value: 'say "hi"' },
      { key: 'SINGLE', value: "it's ok" },
      { key: 'BOTH', value: `a "b" 'c'` },
      { key: 'EQUALS', value: 'postgres://u:p@h/db?a=1&b=2' }
    ];

    const parsed = parseEnv(withEnv('', vars));
    for (const { key, value } of vars) {
      expect(parsed[key]).toBe(value);
    }
  });

  it('replaces existing lines and keeps every other line byte for byte', () => {
    const original = '# keep me\r\nKEEP=1 # note\r\nexport OLD=before\r\n\r\nLAST=stay';
    const next = withEnv(original, [
      { key: 'OLD', value: 'after word' },
      { key: 'NEW', value: 'added' }
    ]);

    expect(next).toBe("# keep me\r\nKEEP=1 # note\r\nexport OLD='after word'\r\n\r\nLAST=stay\nNEW=added\n");
    expect(parseEnv(next)).toEqual({ KEEP: '1', OLD: 'after word', LAST: 'stay', NEW: 'added' });
  });

  it('refuses a value with a line break', () => {
    expect(() => withEnv('', [{ key: 'BAD', value: 'line1\nline2' }])).toThrow();
    expect(() => withEnv('', [{ key: 'BAD', value: 'line1\rline2' }])).toThrow();
  });
});
