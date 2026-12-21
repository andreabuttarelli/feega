import EncodeWorkerSource from './webp-encode.worker?worker&inline';
import { webpEncoder, type EncodeWorker } from './webp-encoder';

const WEBP = 'image/webp';
const QUALITY = 0.82;

function webpOnMainThread(png: string): Promise<string> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d')?.drawImage(image, 0, 0);
      const out = canvas.toDataURL(WEBP, QUALITY);
      resolve(out.startsWith(`data:${WEBP}`) ? out : png);
    };
    image.onerror = () => resolve(png);
    image.src = png;
  });
}

const spawn = (): EncodeWorker | null => (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined' ? null : (new EncodeWorkerSource() as unknown as EncodeWorker));

const decodePng = async (png: string) => createImageBitmap(await (await fetch(png)).blob());

export const webpOf = webpEncoder({ worker: spawn, decode: decodePng, fallback: webpOnMainThread });
