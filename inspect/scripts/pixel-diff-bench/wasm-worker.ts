import type { DiffRequest } from '../../src/webview/pixel-differ';

declare const WASM_BASE64: string;

type Exports = {
  memory: WebAssembly.Memory;
  reset?: () => void;
  alloc?: (length: number) => number;
  diff?: (before: number, bw: number, bh: number, after: number, aw: number, ah: number, out: number) => number;
  blood_alloc?: (length: number, align: number) => number;
  blood_free?: (pointer: number, length: number) => void;
  b_pixel_diff?: (before: number, beforeLength: number, bw: number, bh: number, after: number, afterLength: number, aw: number, ah: number, out: number, outLength: number) => number;
};

const CHANNELS = 4;
const BYTE_ALIGN = 1;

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
    const sizes = [before.buffer.byteLength, after.buffer.byteLength, outBytes];
    const bloodAlloc = wasm.blood_alloc;
    wasm.reset?.();
    const at = sizes.map((size) => (bloodAlloc ? bloodAlloc(Math.max(size, 1), BYTE_ALIGN) : wasm.alloc!(size)));
    const [beforeAt, afterAt, outAt] = at;
    new Uint8Array(wasm.memory.buffer, beforeAt, sizes[0]).set(new Uint8Array(before.buffer));
    new Uint8Array(wasm.memory.buffer, afterAt, sizes[1]).set(new Uint8Array(after.buffer));
    const copiedIn = performance.now();

    const changed = wasm.b_pixel_diff
      ? wasm.b_pixel_diff(beforeAt, sizes[0], before.width, before.height, afterAt, sizes[1], after.width, after.height, outAt, outBytes)
      : wasm.diff!(beforeAt, before.width, before.height, afterAt, after.width, after.height, outAt);
    const computed = performance.now();

    const buffer = wasm.memory.buffer.slice(outAt, outAt + outBytes) as ArrayBuffer;
    at.forEach((pointer, index) => wasm.blood_free?.(pointer, Math.max(sizes[index], 1)));
    const copiedOut = performance.now();

    scope.postMessage({ timing: { copyIn: copiedIn - started, compute: computed - copiedIn, copyOut: copiedOut - computed } });
    scope.postMessage({ id: data.id, width, height, buffer, changed, share: width * height === 0 ? 0 : changed / (width * height) }, [buffer]);
  };

  scope.postMessage({ ready: true });
});
