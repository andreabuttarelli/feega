import { diffPixels } from '../../src/webview/pixel-diff.reference';
import type { DiffReply, DiffRequest, Plane } from '../../src/webview/pixel-differ';

const scope = self as unknown as { onmessage: (event: { data: DiffRequest }) => void; postMessage: (reply: DiffReply, transfer?: Transferable[]) => void };

const rasterOf = ({ width, height, buffer }: Plane) => ({ width, height, data: new Uint8ClampedArray(buffer) });

scope.onmessage = ({ data }) => {
  const found = diffPixels(rasterOf(data.before), rasterOf(data.after));
  const buffer = found.overlay.data.buffer as ArrayBuffer;
  scope.postMessage({ id: data.id, width: found.overlay.width, height: found.overlay.height, buffer, changed: found.changed, share: found.share }, [buffer]);
};

scope.postMessage({ ready: true });
