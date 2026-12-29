export const DRAWN_MESSAGE = 'feega:browser-drawn';

const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:";
const BARE_CSS = 'html,body{margin:0!important;padding:0!important;background:transparent!important}';
const SCRIPT_END = /<\/(script)/gi;
const COMMENT_OPEN = /<!--/g;
const STYLE_END = /<\/(style)/gi;

const REPORT = `(() => {
  let failed = false;
  const tell = (ok, reason) => parent.postMessage({ type: '${DRAWN_MESSAGE}', ok, reason }, '*');
  const fail = (reason) => { failed = true; tell(false, String(reason)); };
  addEventListener('error', (event) => fail(event.message));
  addEventListener('unhandledrejection', (event) => fail(event.reason));
  addEventListener('securitypolicyviolation', (event) => fail('blocked ' + event.violatedDirective));
  addEventListener('load', () => setTimeout(() => failed || tell(true, ''), 50));
})();`;

const script = (code: string): string => `<script>${code.replace(SCRIPT_END, '<\\/$1').replace(COMMENT_OPEN, '<\\!--')}</script>`;

const style = (css: string): string => (css ? `<style>${css.replace(STYLE_END, '<\\/$1')}</style>` : '');

export type Page = { styles: string[]; body: string; scripts: string[] };

export const documentOf = ({ styles, body, scripts }: Page): string =>
  [
    '<!doctype html>',
    '<html>',
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
    script(REPORT),
    ...styles.map(style),
    style(BARE_CSS),
    '</head>',
    '<body>',
    `<div id="root">${body}</div>`,
    ...scripts.map(script),
    '</body>',
    '</html>'
  ].join('\n');
