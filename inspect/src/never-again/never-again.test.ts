import { describe, expect, it } from 'vitest';
import { cleanNeverText, neverAgainPrompt, NeverWhere, sameNeverText, type NeverEntry } from './never-again';

const entry = (text: string, where = NeverWhere.Chat, at = 1000): NeverEntry => ({ id: 'n1', text, at, where });

describe('neverAgainPrompt', () => {
  it('adds nothing when the list is empty', () => {
    expect(neverAgainPrompt([])).toBeNull();
  });

  it('formats every entry as standing instructions in the person words', () => {
    const prompt = neverAgainPrompt([
      entry('dark mode toggle'),
      entry('Non suggerire mai pop-up per la newsletter', NeverWhere.Card, 2000),
      entry('アニメーションを追加しないで', NeverWhere.Phone, 3000)
    ]);

    expect(prompt).not.toBeNull();
    expect(prompt).toContain('- dark mode toggle');
    expect(prompt).toContain('- Non suggerire mai pop-up per la newsletter');
    expect(prompt).toContain('- アニメーションを追加しないで');
  });
});

describe('cleanNeverText', () => {
  it('collapses whitespace and trims', () => {
    expect(cleanNeverText('  no   cookie\n\tbanner  ')).toBe('no cookie banner');
  });

  it('rejects empty or blank text', () => {
    expect(cleanNeverText('')).toBeNull();
    expect(cleanNeverText('   \n\t  ')).toBeNull();
  });
});

describe('sameNeverText', () => {
  it('matches equal text regardless of case or extra spaces', () => {
    expect(sameNeverText('Dark mode toggle', '  dark  mode toggle ')).toBe(true);
    expect(sameNeverText('dark mode', 'light mode')).toBe(false);
  });
});
