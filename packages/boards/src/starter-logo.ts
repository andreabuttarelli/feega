const MOST_BYTES = 24_000;
const UNSAFE = /<script|<foreignObject|<image|href\s*=\s*["'](?!#)|on\w+\s*=/i;
const VIEW_BOX = /viewBox\s*=\s*["']\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i;
const RECT = /<rect\b[^>]*>/gi;
const SQUAREST = 1.4;
const NEARLY_WHOLE = 0.9;

const sideOf = (tag: string, name: string, whole: number): number => {
  const value = new RegExp(`\\s${name}\\s*=\\s*["']([\\d.]+)(%?)`, 'i').exec(tag);

  return value ? Number(value[1]) * (value[2] ? whole / 100 : 1) : 0;
};

export function logoShape(svg: string): string | null {
  const box = VIEW_BOX.exec(svg);
  if (!box || svg.length > MOST_BYTES || UNSAFE.test(svg)) {
    return null;
  }
  const [w, h] = [Number(box[3]), Number(box[4])];
  const plate = [...svg.matchAll(RECT)].some(([tag]) => sideOf(tag, 'width', w) >= w * NEARLY_WHOLE && sideOf(tag, 'height', h) >= h * NEARLY_WHOLE);

  return plate || w / h > SQUAREST || h / w > SQUAREST ? null : svg;
}
