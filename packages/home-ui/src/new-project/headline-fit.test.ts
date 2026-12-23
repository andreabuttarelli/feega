import { describe, expect, it } from 'vitest';
import { isUppercase, wordEm } from './headline-fit';

describe('wordEm', () => {
  it('sizes a headline by its longest word, wider for capitals', () => {
    expect(wordEm('FUOCO VIVO, TAVOLA PIENA.', true)).toBe(5);
    expect(wordEm('Pappardelle al ragù', false)).toBe(7);
  });

  it('stays inside the sizes the page and the preview define', () => {
    expect(wordEm('Ok', false)).toBe(2);
    expect(wordEm(`${'a'.repeat(60)} e altro`, false)).toBe(24);
  });

  it('knows a headline written in capitals', () => {
    expect(isUppercase('STAND STEADY')).toBe(true);
    expect(isUppercase('Stand steady')).toBe(false);
  });
});
