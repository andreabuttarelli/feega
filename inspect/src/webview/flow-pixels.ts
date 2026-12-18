const CHANNELS = 4;
const SAMPLE = { w: 64, h: 40 };
const MIN_STD_DEV = 2;
const LUMA = [0.299, 0.587, 0.114];

export function isFlat(rgba: ArrayLike<number>): boolean {
  const count = Math.floor(rgba.length / CHANNELS);
  if (count === 0) {
    return true;
  }
  const lumas: number[] = [];
  for (let i = 0; i < count; i++) {
    const at = i * CHANNELS;
    lumas.push(rgba[at] * LUMA[0] + rgba[at + 1] * LUMA[1] + rgba[at + 2] * LUMA[2]);
  }
  const mean = lumas.reduce((sum, one) => sum + one, 0) / count;
  const variance = lumas.reduce((sum, one) => sum + (one - mean) ** 2, 0) / count;

  return Math.sqrt(variance) < MIN_STD_DEV;
}

export function isUsablePicture(picture: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = SAMPLE.w;
      canvas.height = SAMPLE.h;
      const context = canvas.getContext('2d');
      if (!context || image.naturalWidth === 0 || image.naturalHeight === 0) {
        resolve(false);

        return;
      }
      context.drawImage(image, 0, 0, SAMPLE.w, SAMPLE.h);
      resolve(!isFlat(context.getImageData(0, 0, SAMPLE.w, SAMPLE.h).data));
    };
    image.onerror = () => resolve(false);
    image.src = picture;
  });
}
