import { describe, expect, it } from 'vitest';
import { localeLabel } from './locale-label';

describe('localeLabel', () => {
  const cases: [string, string][] = [
    ['en', 'en'],
    ['EN', 'en'],
    ['it', 'it'],
    ['en-US', 'en-US'],
    ['en-us', 'en-US'],
    ['pt_BR', 'pt-BR'],
    ['zh-hant-tw', 'zh-Hant-TW']
  ];

  it.each(cases)('writes %s as %s', (code, label) => {
    expect(localeLabel(code)).toBe(label);
  });
});
