export const AVATAR_EDGE_PX = 256;
export const AVATAR_ACCEPT = 'image/png,image/jpeg,image/webp';

const OUTPUT_MIME = 'image/webp';
const OUTPUT_QUALITY = 0.9;

export type CropBox = { x: number; y: number; side: number };

export function cropBoxOf(size: { width: number; height: number }): CropBox {
  const side = Math.min(size.width, size.height);

  return { x: Math.floor((size.width - side) / 2), y: Math.floor((size.height - side) / 2), side };
}

export async function squareAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const box = cropBoxOf(bitmap);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_EDGE_PX;
  canvas.height = AVATAR_EDGE_PX;
  canvas.getContext('2d')?.drawImage(bitmap, box.x, box.y, box.side, box.side, 0, 0, AVATAR_EDGE_PX, AVATAR_EDGE_PX);
  bitmap.close();

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('avatar encode failed'))), OUTPUT_MIME, OUTPUT_QUALITY));
}
