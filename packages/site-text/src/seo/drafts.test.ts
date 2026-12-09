import { describe, expect, it } from 'vitest';
import { SeoKey } from './model';
import { CLEARED, isSeoOriginal, seoChangesOf, seoOriginal, seoTextOf } from './drafts';

describe('SEO drafts', () => {
  it('tell themselves from page text and turn into changes', () => {
    expect(isSeoOriginal(seoOriginal(SeoKey.Title))).toBe(true);
    expect(isSeoOriginal('Hello')).toBe(false);
    expect(seoChangesOf([{ original: seoOriginal(SeoKey.Title), text: 'New' }, { original: seoOriginal(SeoKey.Image), text: CLEARED }, { original: 'Hello', text: 'Hi' }])).toEqual({ title: 'New', image: '' });
  });

  it('store a cleared value as a non empty text', () => {
    expect(seoTextOf('')).toBe(CLEARED);
    expect(seoTextOf('a')).toBe('a');
  });
});
