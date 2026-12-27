import { INTERACTIVE_HEIGHT } from '../host/data/interactive-limits';

export enum FrameCall {
  State = 'state',
  Ask = 'ask',
  Open = 'open',
  Resize = 'resize'
}

export const ASK_MAX = 500;
export const STATE_MAX = 16_384;

const OPENABLE = ['page', 'view', 'board', 'table'];
const TARGET = /^[\w][\w./-]{0,119}$/;
const PARENT_DIRECTORY = /\.\./;

export type FrameMessage =
  | { call: FrameCall.State; value: unknown }
  | { call: FrameCall.Ask; text: string }
  | { call: FrameCall.Open; kind: string; id: string }
  | { call: FrameCall.Resize; height: number };

export type FrameInput = { html: string; css?: string; js?: string; data: Record<string, unknown>; state: unknown; tokens: Record<string, string>; id: string; nonce?: string };

const policyFor = (nonce?: string) => ["default-src 'none'", "img-src data:", "style-src 'unsafe-inline'", `script-src ${nonce ? `'nonce-${nonce}'` : "'unsafe-inline'"}`, "connect-src 'none'", "frame-src 'none'", "form-action 'none'", "base-uri 'none'"].join('; ');

const BRIDGE = `(function(){var ID=__ID__,D=__DATA__,S=__STATE__,waiting=[],done=false;
function post(m){m.feega=ID;parent.postMessage(m,'*')}
window.feega={data:D,state:S,
ready:function(f){done?f(window.feega):waiting.push(f)},
setState:function(v){S=v;window.feega.state=v;post({call:'state',value:v})},
ask:function(t){post({call:'ask',text:String(t)})},
open:function(kind,id){post({call:'open',kind:String(kind),id:String(id)})}};
function size(){post({call:'resize',height:document.documentElement.scrollHeight})}
function start(){done=true;waiting.forEach(function(f){try{f(window.feega)}catch(e){console.error(e)}});size()}
document.readyState==='complete'?start():addEventListener('load',start);
if(window.ResizeObserver){new ResizeObserver(size).observe(document.body)}
})();`;

const LINE_SEPARATORS = new RegExp('[\\u2028\\u2029]', 'g');
const literal = (value: unknown): string => JSON.stringify(value ?? null).replace(/</g, '\\u003c').replace(LINE_SEPARATORS, (mark) => `\\u${mark.charCodeAt(0).toString(16)}`);

const variables = (tokens: Record<string, string>): string =>
  Object.entries(tokens)
    .map(([name, value]) => `--feega-${name}:${value.replace(/[;{}<]/g, '')}`)
    .join(';');

const BASE_CSS = 'html,body{margin:0}body{background:transparent;color:var(--feega-text);font:var(--feega-size,13px)/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:2px}*{box-sizing:border-box}button,input,select,textarea{font:inherit;color:inherit}button{background:var(--feega-raised);border:0;border-radius:var(--feega-radius,8px);padding:6px 12px;cursor:pointer}input,select,textarea{background:var(--feega-raised);border:1px solid var(--feega-line);border-radius:var(--feega-radius,8px);padding:6px 8px}';

export function frameDoc({ html, css, js, data, state, tokens, id, nonce }: FrameInput): string {
  const bridge = BRIDGE.replace('__ID__', literal(id)).replace('__DATA__', literal(data)).replace('__STATE__', literal(state));
  const own = (js ?? '').replace(/<\/script/gi, '<\\/script');
  const tag = nonce ? ` nonce="${nonce}"` : '';
  const style = (css ?? '').replace(/<\/style/gi, '<\\/style');

  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policyFor(nonce)}"><style>:root{${variables(tokens)}}${BASE_CSS}${style}</style></head><body>${html}<script${tag}>${bridge}</script><script${tag}>${own}</script></body></html>`;
}

const text = (value: unknown): value is string => typeof value === 'string';

export function parseFrameCall(raw: unknown, id: string): FrameMessage | null {
  const message = raw as Record<string, unknown> | null;
  if (typeof raw !== 'object' || message === null || message.feega !== id) {
    return null;
  }
  if (message.call === FrameCall.State) {
    return JSON.stringify(message.value ?? null).length <= STATE_MAX ? { call: FrameCall.State, value: message.value ?? null } : null;
  }
  if (message.call === FrameCall.Ask) {
    const words = text(message.text) ? message.text.trim() : '';

    return words && words.length <= ASK_MAX ? { call: FrameCall.Ask, text: words } : null;
  }
  if (message.call === FrameCall.Open) {
    const ok = text(message.kind) && OPENABLE.includes(message.kind) && text(message.id) && TARGET.test(message.id) && !PARENT_DIRECTORY.test(message.id);

    return ok ? { call: FrameCall.Open, kind: message.kind as string, id: message.id as string } : null;
  }
  if (message.call === FrameCall.Resize && typeof message.height === 'number' && Number.isFinite(message.height)) {
    return { call: FrameCall.Resize, height: Math.min(INTERACTIVE_HEIGHT.max, Math.max(INTERACTIVE_HEIGHT.min, Math.round(message.height))) };
  }

  return null;
}
