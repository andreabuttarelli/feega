export type Question = { readonly q: string; readonly a: string };

export type Sourced = { readonly source: string; readonly needle: string };

export type Meta = { readonly title: string; readonly description: string };

export const DOCS_PREFIX = 'web-docs/src/content/docs';

export const docsHref = (slug: string): string => `https://docs.feega.app${slug}`;
