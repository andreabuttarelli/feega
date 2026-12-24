export type Rgb = [number, number, number];

export const INK_DARK = '#141414';
export const INK_LIGHT = '#ffffff';

const LIGHT_ABOVE = 0.6;
const RED_WEIGHT = 0.299;
const GREEN_WEIGHT = 0.587;
const BLUE_WEIGHT = 0.114;
const CHANNEL_MAX = 255;
const SAMPLE_PX = 8;

export const inkOn = ([red, green, blue]: Rgb): string => ((RED_WEIGHT * red + GREEN_WEIGHT * green + BLUE_WEIGHT * blue) / CHANNEL_MAX > LIGHT_ABOVE ? INK_DARK : INK_LIGHT);

export const cssOf = ([red, green, blue]: Rgb): string => `rgb(${red} ${green} ${blue})`;

export async function cornerOf(picture: string): Promise<Rgb | null> {
  const image = new Image();
  image.src = picture;
  await image.decode().catch(() => undefined);
  if (image.naturalWidth === 0) {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_PX;
  canvas.height = SAMPLE_PX;
  const context = canvas.getContext('2d');
  if (context === null) {
    return null;
  }

  context.drawImage(image, 0, 0, SAMPLE_PX, SAMPLE_PX);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;

  return [red, green, blue];
}
