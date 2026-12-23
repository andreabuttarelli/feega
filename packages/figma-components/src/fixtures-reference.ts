import type { FigmaColor, FigmaNode, FigmaPaint } from './figma-file';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const BYTE = 255;
const HIDDEN_TYPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'REGULAR_POLYGON', 'ELLIPSE']);

const escaped = (text: string) => text.replace(/[&<>"']/g, (char) => ESCAPES[char]!);

const rgba = ({ r, g, b, a = 1 }: FigmaColor, opacity = 1) => `rgba(${Math.round(r * BYTE)}, ${Math.round(g * BYTE)}, ${Math.round(b * BYTE)}, ${a * opacity})`;

const visible = (node: FigmaNode) => (node.children ?? []).filter((child) => child.visible !== false);

const solidOf = (paints: FigmaPaint[] | undefined) => paints?.find((paint) => paint.type === 'SOLID' && paint.visible !== false);

function background(node: FigmaNode, urls: Record<string, string>): string[] {
  const layers: string[] = [];
  for (const paint of [...(node.fills ?? [])].reverse()) {
    if (paint.type === 'IMAGE' && paint.imageRef && urls[paint.imageRef]) {
      layers.push(`background: center / cover url('${urls[paint.imageRef]}')`);
    }
    if (paint.type === 'GRADIENT_LINEAR' && paint.gradientStops) {
      layers.push(`background: linear-gradient(to right, ${paint.gradientStops.map((stop) => `${rgba(stop.color)} ${stop.position * 100}%`).join(', ')})`);
    }
  }
  const fill = solidOf(node.fills);

  return layers.length ? layers.slice(0, 1) : fill ? [`background: ${rgba(fill.color!, fill.opacity)}`] : [];
}

function shadows(node: FigmaNode): string[] {
  const stroke = solidOf(node.strokes);
  const inner = stroke && node.strokeWeight ? [`inset 0 0 0 ${node.strokeWeight}px ${rgba(stroke.color!, stroke.opacity)}`] : [];
  const drops = (node.effects ?? []).filter((effect) => effect.type === 'DROP_SHADOW' && effect.color).map((effect) => `${effect.offset?.x ?? 0}px ${effect.offset?.y ?? 0}px ${effect.radius ?? 0}px ${effect.spread ?? 0}px ${rgba(effect.color!)}`);
  const all = [...inner, ...drops];

  return all.length ? [`box-shadow: ${all.join(', ')}`] : [];
}

const TEXT_ALIGN: Record<string, string> = { CENTER: 'center', RIGHT: 'right', LEFT: 'left' };

function textStyle(node: FigmaNode): string[] {
  const style = node.style ?? {};
  const fill = solidOf(node.fills);
  const wraps = node.layoutSizingHorizontal !== 'HUG';

  return [
    `font-family: '${style.fontFamily}', sans-serif`,
    `font-size: ${style.fontSize}px`,
    `font-weight: ${style.fontWeight}`,
    `line-height: ${style.lineHeightPx}px`,
    ...(style.letterSpacing ? [`letter-spacing: ${style.letterSpacing}px`] : []),
    ...(style.textCase === 'UPPER' ? ['text-transform: uppercase'] : []),
    ...(TEXT_ALIGN[style.textAlignHorizontal ?? ''] ? [`text-align: ${TEXT_ALIGN[style.textAlignHorizontal!]}`] : []),
    ...(fill ? [`color: ${rgba(fill.color!, fill.opacity)}`] : []),
    `white-space: ${wraps ? 'normal' : 'nowrap'}`
  ];
}

function vectorOf(node: FigmaNode, box: string): string {
  const { width, height } = node.absoluteBoundingBox!;
  const fill = solidOf(node.fills);
  const paths = (node.fillGeometry ?? []).map(({ path, windingRule }) => `<path d="${path}" fill="${fill ? rgba(fill.color!, fill.opacity) : 'currentColor'}"${windingRule === 'EVENODD' ? ' fill-rule="evenodd"' : ''}/>`);

  return `<svg style="${box}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${paths.join('')}</svg>`;
}

function render(node: FigmaNode, origin: { x: number; y: number }, urls: Record<string, string>, root = false): string {
  const { x, y, width, height } = node.absoluteBoundingBox!;
  const box = `position: absolute; left: ${x - origin.x}px; top: ${y - origin.y}px; width: ${width}px; height: ${height}px; box-sizing: border-box`;
  if (node.type === 'TEXT') {
    return `<div style="${[box, ...textStyle(node)].join('; ')}">${escaped(node.characters ?? '')}</div>`;
  }
  if (HIDDEN_TYPES.has(node.type)) {
    return vectorOf(node, box);
  }
  const own = [root ? 'position: relative' : box, ...(root ? [`width: ${width}px; height: ${height}px; box-sizing: border-box`] : []), ...background(node, urls), ...shadows(node), ...(node.cornerRadius ? [`border-radius: ${node.cornerRadius}px`] : []), ...(node.opacity !== undefined && node.opacity < 1 ? [`opacity: ${node.opacity}`] : [])];

  return `<div style="${own.join('; ')}">${visible(node).map((child) => render(child, { x, y }, urls)).join('')}</div>`;
}

export function referenceHtml(root: FigmaNode, urls: Record<string, string>): string {
  const { x, y } = root.absoluteBoundingBox!;

  return render(root, { x, y }, urls, true);
}
