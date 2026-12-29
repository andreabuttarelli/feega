import { browserFrames } from '../../../packages/board-render/src/browser-frames';
import { boardRenderSource } from '../../src/webview/board-render-source';

const LIMITS = { compileMs: 60_000, ms: 3_000, chars: 1_000_000, idleMs: 60_000 };

const draw = browserFrames({
  compiler: boardRenderSource,
  read: async (path) => (await (await fetch(`/read?path=${encodeURIComponent(path)}`)).json()).source,
  nonce: () => document.querySelector<HTMLScriptElement>('script[nonce]')!.nonce,
  limits: LIMITS
});

Object.assign(window, { draw });
