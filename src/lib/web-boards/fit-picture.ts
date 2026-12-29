const KEPT_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const KEPT_BYTES = 2_500_000;
const MAX_SIDE = 2400;
const QUALITY = 0.85;
const TARGETS = ['image/webp', 'image/jpeg'];
const EXT: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg' };

async function imageOf(file: File): Promise<HTMLImageElement | null> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  const ready = await image.decode().then(
    () => true,
    () => false
  );
  URL.revokeObjectURL(url);

  return ready ? image : null;
}

function drawn(image: HTMLImageElement): HTMLCanvasElement {
  const { naturalWidth: w, naturalHeight: h } = image;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);

  return canvas;
}

const encoded = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

export async function fitPicture(file: File): Promise<File> {
  if (KEPT_TYPES.has(file.type) && file.size <= KEPT_BYTES) {
    return file;
  }
  const image = await imageOf(file);
  const canvas = image && drawn(image);
  for (const type of canvas ? TARGETS : []) {
    const blob = await encoded(canvas!, type);
    if (blob?.type === type) {
      return new File([blob], `picture.${EXT[type]}`, { type });
    }
  }

  return file;
}
