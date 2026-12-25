import type { DiffRequest } from '../../src/webview/pixel-differ';

declare const WASM_BASE64: string;

type Exports = {
  memory: WebAssembly.Memory;
  reset: () => void;
  alloc: (length: number) => number;
  diff: (before: number, bw: number, bh: number, after: number, aw: number, ah: number, out: number) => number;
};

const CHANNELS = 4;

const scope = self as unknown as {
  onmessage: (event: { data: DiffRequest }) => void;
  postMessage: (reply: unknown, transfer?: Transferable[]) => void;
};

const bytes = Uint8Array.from(atob(WASM_BASE64), (each) => each.charCodeAt(0));

WebAssembly.instantiate(bytes, {}).then(({ instance }) => {
  const wasm = instance.exports as unknown as Exports;

  scope.onmessage = ({ data }) => {
    const { before, after } = data;
    const width = Math.max(before.width, after.width);
    const height = Math.max(before.height, after.height);
    const outBytes = width * height * CHANNELS;

    const started = performance.now();
    wasm.reset();
    const beforeAt = wasm.alloc(before.buffer.byteLength);
    const afterAt = wasm.alloc(after.buffer.byteLength);
    const outAt = wasm.alloc(outBytes);
    new Uint8Array(wasm.memory.buffer, beforeAt, before.buffer.byteLength).set(new Uint8Array(before.buffer));
    new Uint8Array(wasm.memory.buffer, afterAt, after.buffer.byteLength).set(new Uint8Array(after.buffer));
    const copiedIn = performance.now();

    const changed = wasm.diff(beforeAt, before.width, before.height, afterAt, after.width, after.height, outAt);
    const computed = performance.now();

    const buffer = wasm.memory.buffer.slice(outAt, outAt + outBytes) as ArrayBuffer;
    const copiedOut = performance.now();

    scope.postMessage({ timing: { copyIn: copiedIn - started, compute: computed - copiedIn, copyOut: copiedOut - computed } });
    scope.postMessage({ id: data.id, width, height, buffer, changed, share: width * height === 0 ? 0 : changed / (width * height) }, [buffer]);
  };

  scope.postMessage({ ready: true });
});
