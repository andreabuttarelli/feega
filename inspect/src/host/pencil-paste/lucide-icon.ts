import * as lucideIcons from 'lucide-static';
import { pathData } from '../penpot-paste/penpot-path';

const ICON_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;
const TAG_RE = /<(path|circle|rect|line|ellipse|polyline|polygon)\b([^>]*)\/?>/gi;
const ATTR_RE = /([a-z][a-z0-9-]*)="([^"]*)"/gi;
const NUM_RE = /-?(?:\d+\.?\d*|\.\d+)/g;
const CMD_RE = /([MLHVCSQTAZmlhvcsqtaz])([^MLHVCSQTAZmlhvcsqtaz]*)/g;
const PATH_NUM_RE = /\s*,?\s*(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gy;
const ARC_FLAG_RE = /\s*,?\s*([01])/gy;

export const LUCIDE_VIEWBOX = 24;
export const LUCIDE_STROKE = 2;

function expandArcs(args: string): string {
  const out: string[] = [];
  let pos = 0;

  while (pos < args.length) {
    while (pos < args.length && /[\s,]/.test(args[pos])) {
      pos += 1;
    }
    if (pos >= args.length) {
      break;
    }

    const parts: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      const re = i === 3 || i === 4 ? ARC_FLAG_RE : PATH_NUM_RE;
      re.lastIndex = pos;
      const match = re.exec(args);
      if (!match) {
        return args;
      }

      parts.push(match[1]);
      pos = re.lastIndex;
    }

    out.push(parts.join(' '));
  }

  return out.join(' ');
}

function normalizePath(raw: string): string {
  const pieces: string[] = [];
  let first = true;
  CMD_RE.lastIndex = 0;

  for (let match = CMD_RE.exec(raw); match; match = CMD_RE.exec(raw)) {
    const cmd = match[1];
    const args = match[2];

    if (first && cmd === 'm') {
      const nums = args.match(NUM_RE) ?? [];
      if (nums.length >= 2) {
        pieces.push(`M${nums[0]} ${nums[1]}`);
        if (nums.length > 2) {
          pieces.push(`l${nums.slice(2).join(' ')}`);
        }
        first = false;
        continue;
      }
    }

    first = false;
    if (cmd === 'a' || cmd === 'A') {
      pieces.push(`${cmd}${expandArcs(args)}`);
      continue;
    }

    pieces.push(`${cmd}${args}`);
  }

  return pieces.join(' ');
}

function toPascal(kebab: string): string {
  return kebab
    .toLowerCase()
    .split('-')
    .map((part) => (part ? `${part[0].toUpperCase()}${part.slice(1)}` : ''))
    .join('');
}

function attrsOf(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;

  for (let match = ATTR_RE.exec(raw); match; match = ATTR_RE.exec(raw)) {
    out[match[1]] = match[2];
  }

  return out;
}

function numAttr(attrs: Record<string, string>, key: string, fallback = 0): number {
  const parsed = Number(attrs[key]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function rectPath(attrs: Record<string, string>): string {
  const x = numAttr(attrs, 'x');
  const y = numAttr(attrs, 'y');
  const w = numAttr(attrs, 'width');
  const h = numAttr(attrs, 'height');
  const rawRx = attrs.rx !== undefined ? numAttr(attrs, 'rx') : attrs.ry !== undefined ? numAttr(attrs, 'ry') : 0;
  const rawRy = attrs.ry !== undefined ? numAttr(attrs, 'ry') : rawRx;
  const rx = Math.min(Math.max(0, rawRx), w / 2);
  const ry = Math.min(Math.max(0, rawRy), h / 2);

  if (rx <= 0 || ry <= 0) {
    return `M${x} ${y}h${w}v${h}h${-w}Z`;
  }

  return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${-(w - 2 * rx)}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${-(h - 2 * ry)}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`;
}

function polyPath(raw: string, closed: boolean): string {
  const nums = (raw.match(NUM_RE) ?? []).map(Number);
  if (nums.length < 4 || nums.length % 2 !== 0) {
    return '';
  }

  const parts: string[] = [`M${nums[0]} ${nums[1]}`];
  for (let i = 2; i < nums.length; i += 2) {
    parts.push(`L${nums[i]} ${nums[i + 1]}`);
  }

  return closed ? `${parts.join('')}Z` : parts.join('');
}

function shapePath(tag: string, attrs: Record<string, string>): string {
  if (tag === 'path') {
    return normalizePath(attrs.d ?? '');
  }
  if (tag === 'line') {
    return `M${numAttr(attrs, 'x1')} ${numAttr(attrs, 'y1')}L${numAttr(attrs, 'x2')} ${numAttr(attrs, 'y2')}`;
  }
  if (tag === 'circle') {
    const cx = numAttr(attrs, 'cx');
    const cy = numAttr(attrs, 'cy');
    const r = numAttr(attrs, 'r');
    return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }
  if (tag === 'ellipse') {
    const cx = numAttr(attrs, 'cx');
    const cy = numAttr(attrs, 'cy');
    const rx = numAttr(attrs, 'rx');
    const ry = numAttr(attrs, 'ry');
    return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
  }
  if (tag === 'rect') {
    return rectPath(attrs);
  }
  if (tag === 'polyline') {
    return polyPath(attrs.points ?? '', false);
  }
  if (tag === 'polygon') {
    return polyPath(attrs.points ?? '', true);
  }

  return '';
}

export function lucidePathOf(name: string): string | null {
  const trimmed = name.trim();
  if (!ICON_NAME_RE.test(trimmed)) {
    return null;
  }

  const key = toPascal(trimmed);
  if (!Object.prototype.hasOwnProperty.call(lucideIcons, key)) {
    return null;
  }

  const raw = (lucideIcons as Record<string, unknown>)[key];
  if (typeof raw !== 'string') {
    return null;
  }

  const pieces: string[] = [];
  TAG_RE.lastIndex = 0;

  for (let match = TAG_RE.exec(raw); match; match = TAG_RE.exec(raw)) {
    const segment = shapePath(match[1].toLowerCase(), attrsOf(match[2]));
    if (segment) {
      pieces.push(segment);
    }
  }

  const combined = pieces.join(' ');
  const cleaned = pathData(combined, { x: 0, y: 0 });
  return cleaned || null;
}
