const DATA_HTML_PREFIX = 'data:text/html;charset=utf-8,';

export type PageSource = { uri: string } | { html: string };

export const pageSourceOf = (url: string): PageSource => (url.startsWith(DATA_HTML_PREFIX) ? { html: decodeURIComponent(url.slice(DATA_HTML_PREFIX.length)) } : { uri: url });
