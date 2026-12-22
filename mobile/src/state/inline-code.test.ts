import { describe, expect, it } from 'vitest';
import { CodeLook, chipTextOf, codeLookOf } from './inline-code';

describe('codeLookOf', () => {
  it('fills a short snippet', () => {
    expect(codeLookOf('npm run dev')).toBe(CodeLook.Filled);
  });

  it('leaves no background on a snippet that wraps over lines', () => {
    expect(codeLookOf('/private/tmp/claude-501/-Users-andreabuttarelli/scratchpad/fin/proj/notes.md')).toBe(CodeLook.Plain);
  });
});

describe('chipTextOf', () => {
  it('pads with spaces that never break, so a chip moves to the next line whole', () => {
    expect(chipTextOf('index.html')).toBe('\u00A0index.html\u00A0');
    expect(chipTextOf('a b.ts')).toBe('\u00A0a\u00A0b.ts\u00A0');
  });
});
