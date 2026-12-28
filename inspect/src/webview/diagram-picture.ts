const SCALE = 2;
const GROUND = '#1e1e1e';
const PNG = 'image/png';
const SVG_NS = 'http://www.w3.org/2000/svg';
const FALLBACK_SIZE = 600;

const sizeOf = (svg: string): { width: number; height: number } => {
  const box = svg.match(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/);

  return box ? { width: Number(box[1]), height: Number(box[2]) } : { width: FALLBACK_SIZE, height: FALLBACK_SIZE };
};

const standalone = (svg: string, width: number, height: number): string => svg.replace(/^<svg/, `<svg xmlns="${SVG_NS}" width="${width}" height="${height}"`);

const loaded = (source: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The diagram could not become a picture.'));
    image.src = source;
  });

export async function pictureOf(svg: string): Promise<Blob> {
  const { width, height } = sizeOf(svg);
  const image = await loaded(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(standalone(svg, width, height))}`);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * SCALE);
  canvas.height = Math.ceil(height * SCALE);
  const paint = canvas.getContext('2d')!;
  paint.fillStyle = GROUND;
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(image, 0, 0, canvas.width, canvas.height);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture made.'))), PNG));
}

export const copyPicture = async (svg: string): Promise<void> => navigator.clipboard.write([new ClipboardItem({ [PNG]: pictureOf(svg) })]);
