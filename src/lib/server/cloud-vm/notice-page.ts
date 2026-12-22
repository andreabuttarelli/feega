export type Notice = { status: number; title: string; text: string; button: { label: string; href: string } };

const escaped = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function noticePage({ status, title, text, button }: Notice): Response {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaped(title)}</title><style>body{font:16px system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;color:#111}main{max-width:28rem;padding:1.5rem}h1{font-size:1.4rem;margin:0 0 .75rem}p{line-height:1.5;margin:0 0 1.5rem}a{display:inline-block;background:#ff5a1f;color:#fff;text-decoration:none;padding:.7rem 1.1rem;border-radius:8px}</style></head><body><main><h1>${escaped(title)}</h1><p>${escaped(text)}</p><a href="${escaped(button.href)}">${escaped(button.label)}</a></main></body></html>`;

  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
