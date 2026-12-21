import type { EncodeReply, EncodeRequest } from './webp-encoder';

const WEBP = 'image/webp';
const QUALITY = 0.82;

const scope = self as unknown as { onmessage: (event: { data: EncodeRequest }) => void; postMessage: (reply: EncodeReply) => void };

scope.onmessage = async ({ data }) => {
  const { id, bitmap } = data;
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type: WEBP, quality: QUALITY });
    if (blob.type !== WEBP) {
      scope.postMessage({ id, error: true });
      return;
    }
    scope.postMessage({ id, url: new FileReaderSync().readAsDataURL(blob) });
  } catch {
    scope.postMessage({ id, error: true });
  }
};
