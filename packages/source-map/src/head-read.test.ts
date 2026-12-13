import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { headOf } from './head-read.js';

const docOf = (head: string) => new JSDOM(`<html><head>${head}</head><body></body></html>`).window.document;

describe('the rendered head', () => {
  it('reads what the page really shows', () => {
    const head = headOf(
      docOf(`<title>Hello</title><meta name="description" content="About us"><meta property="og:title" content="Shared"><meta property="og:description" content="Shared text"><meta property="og:image" content="/og.png"><link rel="canonical" href="https://a.co/"><meta name="robots" content="index, noindex">`)
    );

    expect(head).toEqual({ title: 'Hello', description: 'About us', ogTitle: 'Shared', ogDescription: 'Shared text', image: '/og.png', video: '', canonical: 'https://a.co/', noindex: 'true' });
  });

  it('gives empty text for what the page lacks', () => {
    expect(headOf(docOf(''))).toEqual({ title: '', description: '', ogTitle: '', ogDescription: '', image: '', video: '', canonical: '', noindex: '' });
  });
});
