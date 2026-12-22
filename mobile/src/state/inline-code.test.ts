import { describe, expect, it } from 'vitest';
import { CodeLook, codeLookOf } from './inline-code';

describe('codeLookOf', () => {
  it('fills a short snippet', () => {
    expect(codeLookOf('npm run dev')).toBe(CodeLook.Filled);
  });

  it('leaves no background on a snippet that wraps over lines', () => {
    expect(codeLookOf('/private/tmp/claude-501/-Users-andreabuttarelli/scratchpad/fin/proj/notes.md')).toBe(CodeLook.Plain);
  });
});
