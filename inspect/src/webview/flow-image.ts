const WEBP = 'image/webp';
const QUALITY = 0.82;

export function webpOf(png: string): Promise<string> {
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
