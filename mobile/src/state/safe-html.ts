export const SAFE_POLICY = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";

const POLICY_TAG = `<meta http-equiv="Content-Security-Policy" content="${SAFE_POLICY}">`;
const VIEWPORT_TAG = '<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=6, user-scalable=yes">';
const PICTURE_STYLE = '<style>html,body{margin:0;height:100%;background:transparent}img{display:block;max-width:100%;max-height:100%;margin:auto;position:absolute;inset:0}</style>';

export const pageHtml = (html: string): string => `<!doctype html><html><head>${POLICY_TAG}${VIEWPORT_TAG}</head><body>${html}</body></html>`;

export function pictureHtml(mime: string, data: string, isBase64: boolean): string {
  const source = isBase64 ? `data:${mime};base64,${data}` : `data:${mime};charset=utf-8,${encodeURIComponent(data)}`;

  return `<!doctype html><html><head>${POLICY_TAG}${VIEWPORT_TAG}${PICTURE_STYLE}</head><body><img src="${source}"></body></html>`;
}
