export const HEAD = 'feega:head';
export const HEAD_RESULT = 'feega:head:result';

const NOINDEX = 'noindex';
const NOINDEX_ON = 'true';

const contentOf = (doc, selector, attribute = 'content') => doc.querySelector(selector)?.getAttribute(attribute)?.trim() ?? '';

const noindexOf = (doc) => (contentOf(doc, 'meta[name="robots" i]').toLowerCase().split(',').some((token) => token.trim() === NOINDEX) ? NOINDEX_ON : '');

export const headOf = (doc) => ({
  title: doc.title.trim(),
  description: contentOf(doc, 'meta[name="description" i]'),
  ogTitle: contentOf(doc, 'meta[property="og:title"]'),
  ogDescription: contentOf(doc, 'meta[property="og:description"]'),
  image: contentOf(doc, 'meta[property="og:image"]'),
  video: contentOf(doc, 'meta[property="og:video"]'),
  canonical: contentOf(doc, 'link[rel="canonical"]', 'href'),
  noindex: noindexOf(doc)
});
