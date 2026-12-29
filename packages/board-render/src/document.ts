const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
const BARE_CSS = 'html,body{margin:0!important;padding:0!important}';
const STYLE_END = /<\/(style)/gi;
const DROPPED = 'script,link,meta,base,iframe,frame,object,embed,noscript';
const HANDLER = /^on/i;

const style = (css: string): string => (css ? `<style>${css.replace(STYLE_END, '<\\/$1')}</style>` : '');

export function inertMarkup(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  parsed.querySelectorAll(DROPPED).forEach((node) => node.remove());
  for (const element of parsed.querySelectorAll('*')) {
    for (const name of element.getAttributeNames().filter((name) => HANDLER.test(name))) {
      element.removeAttribute(name);
    }
  }

  return parsed.head.innerHTML + parsed.body.innerHTML;
}

export const documentOf = (styles: string, body: string): string =>
  ['<!doctype html>', '<html>', '<head>', '<meta charset="utf-8">', `<meta http-equiv="Content-Security-Policy" content="${CSP}">`, style(styles), style(BARE_CSS), '</head>', '<body>', `<div id="root">${body}</div>`, '</body>', '</html>'].join('\n');
