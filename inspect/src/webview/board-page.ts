import { markdown } from './ai-markdown';
import { Component, boardFile, type Board, type BoardItem } from './boards-mock';

export const BOARD_MESSAGE = 'feega-board';

export enum BoardEvent {
  Pick = 'pick',
  Select = 'select'
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

const escaped = (text: string): string => text.replace(/[&<>"]/g, (c) => ESCAPES[c]);

const STYLE = `
*{box-sizing:border-box}
html,body{margin:0;height:100%}
body{position:relative;background:#18181b;color:#ececf0;font:15px/1.5 -apple-system,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.item{position:absolute;cursor:default}
.card{width:100%;height:100%;overflow:hidden;border-radius:12px;background:#26262b;padding:22px 26px;box-shadow:0 0 0 1px #ffffff14}
.card h2{margin:0 0 8px;font-size:22px;font-weight:600;letter-spacing:-.02em}
.card p{margin:6px 0}
.md h3{margin:14px 0 4px;font-size:16px;font-weight:600}
.md ul{margin:4px 0;padding-left:20px}
.md code{padding:0 4px;border-radius:4px;background:#ffffff14;font:13px ui-monospace,monospace}
.md .code{margin:8px 0;border-radius:8px;background:#ffffff0f}
.md .copy{display:none}
.md pre{margin:0;padding:10px 12px;overflow:hidden}
.md pre code{padding:0;background:none}
.sticky{background:#ffd75e;color:#2b2200;border-radius:6px;padding:20px;font-size:22px;line-height:1.3;box-shadow:0 8px 24px #0006;transform:rotate(-1.5deg)}
.pair{display:flex;gap:14px;height:100%}
.pair figure{flex:1;min-width:0;margin:0;display:flex;flex-direction:column;gap:6px}
.pair img{flex:1;min-height:0;width:100%;object-fit:cover;object-position:top left;border-radius:8px}
.pair figcaption{color:#a0a0aa;font-size:13px;font-weight:500}
.ref{padding:0;position:relative}
.ref img{width:100%;height:100%;object-fit:cover;object-position:top left}
.ref .route{position:absolute;left:12px;bottom:12px;padding:2px 10px;border-radius:999px;background:#000a;color:#fff;font-size:13px}
.ref .live{position:absolute;right:12px;top:12px;padding:2px 10px;border-radius:999px;background:#000a;color:#fff;font-size:12px}
.arrow{overflow:visible}
.graphic{padding:0;background:linear-gradient(135deg,#ff6a1a,#ff3d6e 55%,#5b3cff);color:#fff;display:flex;flex-direction:column;justify-content:center;padding:0 90px;border-radius:0;box-shadow:0 20px 60px #0008}
.graphic .kicker{font-size:30px;font-weight:600;opacity:.85}
.graphic h1{margin:10px 0 18px;font-size:120px;line-height:1;font-weight:700;letter-spacing:-.045em}
.graphic p{margin:0;font-size:36px;max-width:820px;opacity:.9}
.graphic .pill{position:absolute;right:70px;bottom:60px;padding:12px 28px;border-radius:999px;background:#fff;color:#16161a;font-size:30px;font-weight:600}
.by{position:absolute;top:calc(100% + 8px);left:0;display:flex;align-items:center;gap:6px;color:#a0a0aa;font-size:13px;white-space:nowrap}
.by i{display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:#ff6a1a;color:#fff;font-size:10px;font-style:normal;font-weight:700}
.by em{font-style:normal;opacity:.7}
.sel{outline:2px solid #ff6a1a;outline-offset:2px}
[contenteditable]{outline:2px solid #ff6a1a;outline-offset:2px;cursor:text}
`;

const SCRIPT = `
const send = (payload) => parent.postMessage({ source: '${BOARD_MESSAGE}', ...payload }, '*');
let picked = null;
const itemOf = (el) => el.closest('.item');
const clear = () => { picked?.classList.remove('sel'); picked = null; };
const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== '');
const stylesOf = (el) => { const cs = getComputedStyle(el); const out = {}; for (const name of cs) out[name] = cs.getPropertyValue(name); return out; };
function choose(el) {
  if (!el || el.closest('.by')) return;
  clear();
  picked = el;
  el.classList.add('sel');
  const item = itemOf(el);
  const box = el.getBoundingClientRect();
  send({ event: '${BoardEvent.Pick}', pick: { tag: el.tagName.toLowerCase(), name: el.dataset.name || item?.dataset.c || el.tagName.toLowerCase(), line: Number(el.dataset.line || item?.dataset.line || 1), file: item?.dataset.file, component: item?.dataset.c, rect: { x: box.x, y: box.y, width: box.width, height: box.height }, styles: stylesOf(el), ownText: ownText(el), parentWidth: el.parentElement?.getBoundingClientRect().width ?? box.width, text: el.textContent.trim().slice(0, 200), classes: el.className.replace('sel', '').trim() } });
}
document.addEventListener('click', (e) => { if (e.target.isContentEditable) return; const el = e.target.closest('.item, .item *'); if (el) choose(el); else { clear(); send({ event: '${BoardEvent.Pick}', pick: null }); } });
document.addEventListener('dblclick', (e) => {
  const el = e.target.closest('.item *');
  if (!el || !ownText(el)) return;
  el.contentEditable = 'true';
  el.focus();
  getSelection().selectAllChildren(el);
  el.addEventListener('blur', () => el.removeAttribute('contenteditable'), { once: true });
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.activeElement?.isContentEditable) document.activeElement.blur(); });
addEventListener('message', (e) => { if (e.data?.source === '${BOARD_MESSAGE}' && e.data.event === '${BoardEvent.Select}') choose(document.querySelector('[data-id="' + e.data.id + '"]')); });
`;

const byline = (item: BoardItem): string => (item.author ? `<div class="by"><i>${escaped(item.author.initial)}</i>${escaped(item.author.name)}<em>${escaped(item.author.ago)}</em></div>` : '');

const bodyOf = (item: BoardItem): string => {
  switch (item.component) {
    case Component.Note:
      return `<div class="card"><h2>${escaped(item.title)}</h2><p>${escaped(item.text)}</p></div>`;
    case Component.Doc:
      return `<div class="card"><h2>${escaped(item.title)}</h2><div class="md">${markdown(item.body)}</div></div>`;
    case Component.Image:
      return `<div class="card"><div class="pair">${item.pictures.map((p) => `<figure><img src="${p.src}" alt="${escaped(p.label)}"><figcaption>${escaped(p.label)}</figcaption></figure>`).join('')}</div></div>`;
    case Component.Sticky:
      return `<div class="card sticky"><p>${escaped(item.text)}</p></div>`;
    case Component.Arrow:
      return `<svg class="arrow" width="${item.w}" height="${item.h}" viewBox="0 0 ${item.w} ${item.h}" fill="none" stroke="#ff6a1a" stroke-width="3" stroke-linecap="round"><path d="M4 ${item.h / 2} H${item.w - 6} M${item.w - 22} ${item.h / 2 - 14} L${item.w - 4} ${item.h / 2} L${item.w - 22} ${item.h / 2 + 14}"/></svg>`;
    case Component.PageRef:
      return `<div class="card ref"><img src="${item.src}" alt="${escaped(item.route)}"><span class="live">Live</span><span class="route">${escaped(item.route)}</span></div>`;
    case Component.Graphic:
      return `<div class="card graphic"><span class="kicker">${escaped(item.kicker)}</span><h1>${escaped(item.headline)}</h1><p>${escaped(item.sub)}</p><span class="pill">Start free</span></div>`;
  }
};

export function boardPage(board: Board): string {
  const file = boardFile(board);
  const items = board.items.map((item) => `<div class="item" data-c="${item.component}" data-id="${item.id}" data-line="${item.line}" data-file="${file}" style="left:${item.x}px;top:${item.y}px;width:${item.w}px;height:${item.h}px">${bodyOf(item)}${byline(item)}</div>`).join('');

  return `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}</style></head><body>${items}<script>${SCRIPT}</script></body></html>`;
}
