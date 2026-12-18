import { ALL_SIZES, Direction, activeAt, classRanges, inRange, rangeName, rangeOf, sameRange, type Breakpoint, type Breakpoints, type Range } from '@feega/live-edit/breakpoints';
import { matches, type StyleLayer } from '@feega/live-edit/css-layers';
import { CLASS_RULE, LiveProp, Side, familyRule, type ClassRule, type StyleProp } from '@feega/live-edit/live-fields';
import type { Row } from './controls';
import { askOf, kebab, type AskContext, type Target } from './multi-props';
import type { TextVariants } from '@feega/live-edit/text-variant';
import type { EditAsk } from '../messages';
import { SIZES, Size } from './sizes';

export const FOLLOW = 'follow';

const OPERATOR: Record<Direction, string> = { [Direction.MobileFirst]: '≥', [Direction.DesktopFirst]: '≤' };

const pointOf = (set: Breakpoints, name: string) => set.points.find((p) => p.name === name);

const reach = (set: Breakpoints, point: Breakpoint) => {
  const range = `${OPERATOR[set.direction]} ${point.px}px`;
  return point.name === `${point.px}px` ? range : `${point.name} ${range}`;
};

export function writeTarget(choice: string, fixedSize: boolean, set: Breakpoints, width: number): string | undefined {
  if (choice === ALL_SIZES) {
    return ALL_SIZES;
  }
  if (choice !== FOLLOW && pointOf(set, choice)) {
    return choice;
  }
  return fixedSize ? (activeAt(set, width)?.name ?? ALL_SIZES) : undefined;
}

const rangeText = ({ low, high }: Range): string => {
  if (low !== null && high !== null) {
    return `${low}–${high - 1}px`;
  }

  return high !== null ? `<${high}px` : `≥${low}px`;
};

export function badgeText(set: Breakpoints, target: string | undefined, width: number, device?: string): string {
  if (target === undefined) {
    return `editing: auto · ${width}px`;
  }
  const point = pointOf(set, target);
  const span = rangeOf(target);
  const text = span ? rangeText(span) : point ? reach(set, point) : 'all sizes';

  return `editing: ${device ? `${device} · ` : ''}${text}`;
}

export type FrameScope = { target: string; device: string };

const DESKTOP_WIDTH = SIZES[Size.Desktop].width!;
const TABLET_WIDTH = SIZES[Size.Tablet].width!;
const XL_LABEL = 'XL';
const TABLET_CEILING = SIZES[Size.TabletLandscape].width!;

function tabletSpan(set: Breakpoints): { low: number; high: number } {
  const low = [...set.points].reverse().find((p) => p.px <= TABLET_WIDTH)?.px ?? TABLET_WIDTH;

  return { low, high: set.points.find((p) => p.px > low)?.px ?? TABLET_CEILING };
}

const deviceOf = (width: number): string => Object.values(Size).map((size) => SIZES[size]).find((spec) => spec.width === width)?.label ?? `${width}px`;

export function frameTarget(choice: string, width: number | null, set: Breakpoints): FrameScope | null {
  if (width === null) {
    return null;
  }
  const above = set.points.find((p) => p.px > DESKTOP_WIDTH);
  const xl = above !== undefined && width >= above.px;
  const device = xl ? XL_LABEL : deviceOf(width);
  if (choice === ALL_SIZES || (choice !== FOLLOW && pointOf(set, choice))) {
    return { target: choice, device };
  }

  const { low, high } = tabletSpan(set);
  const targets: [boolean, string][] = [
    [xl, rangeName(above?.px ?? null, null)],
    [width >= DESKTOP_WIDTH, ALL_SIZES],
    [width >= high, activeAt(set, width)?.name ?? ALL_SIZES],
    [width >= low, rangeName(low, high)]
  ];

  return { target: targets.find(([match]) => match)?.[1] ?? rangeName(null, low), device };
}

export const reachItems = (set: Breakpoints): { id: string; label: string }[] => [
  { id: FOLLOW, label: 'Follow the preview' },
  { id: ALL_SIZES, label: 'All sizes' },
  ...set.points.map((p) => ({ id: p.name, label: reach(set, p) }))
];

const ruleOf = (row: Row): { rule: ClassRule | null; side: Side } => {
  const { prop, family, side } = row.change('0');
  return { rule: prop === LiveProp.Class ? familyRule(family ?? '') : CLASS_RULE[prop as StyleProp], side: side ?? Side.All };
};

export function rowRanges(row: Row, classes: string, layers: StyleLayer[], set: Breakpoints): Range[] {
  const { rule, side } = ruleOf(row);
  const properties = Object.keys(kebab(row.preview('0')));
  const authored = layers.filter((l) => properties.some((p) => matches(l.property, p))).map((l) => l.range);
  const ranges = [...(rule ? classRanges(set, classes, (utility) => rule.owns(utility, side)) : []), ...authored];

  return ranges.filter((range, i) => ranges.findIndex((r) => sameRange(r, range)) === i);
}

export enum Mark {
  None = 'none',
  Override = 'override',
  Elsewhere = 'elsewhere'
}

export type Marker = { kind: Mark; title: string; ranges: Range[] };

const PHONE_WIDTH = SIZES[Size.Phone].width!;
const DESKTOP_LABEL = SIZES[Size.Desktop].label;

const devicesOf = (set: Breakpoints): { label: string; width: number }[] => {
  const above = set.points.find((p) => p.px > DESKTOP_WIDTH);
  return [
    { label: SIZES[Size.Phone].label, width: PHONE_WIDTH },
    { label: SIZES[Size.Tablet].label, width: TABLET_WIDTH },
    ...(above ? [{ label: XL_LABEL, width: above.px }] : [])
  ];
};

export function markerOf(ranges: Range[], width: number, device: string, set: Breakpoints): Marker {
  const here = ranges.filter((range) => inRange(range, width));
  if (here.length) {
    return { kind: Mark.Override, title: `Override for ${device} · click to remove`, ranges: here };
  }
  const elsewhere = device === DESKTOP_LABEL ? devicesOf(set).filter((d) => ranges.some((range) => inRange(range, d.width))) : [];

  return elsewhere.length ? { kind: Mark.Elsewhere, title: `Overridden on ${elsewhere.map((d) => d.label).join(', ')}`, ranges: [] } : { kind: Mark.None, title: '', ranges: [] };
}

export function resetAsks(target: Target, row: Row, ranges: Range[], context: AskContext, layers: StyleLayer[] = []): EditAsk[] {
  const properties = Object.keys(kebab(row.preview('0')));
  const blank = (names: string[]) => Object.fromEntries(names.map((name) => [name, '']));
  const declared = (range: Range) => layers.filter((l) => sameRange(l.range, range) && properties.some((p) => matches(l.property, p))).map((l) => l.property);

  return ranges.map((range) => {
    const own = declared(range);
    const css = blank(own.length ? own : properties);

    return { ...askOf(target, row, '', undefined, { ...context, breakpoint: rangeName(range.low, range.high) }), value: '', css };
  });
}

const VARIANT_LABELS: Record<string, string> = { phone: SIZES[Size.Phone].label, tablet: SIZES[Size.Tablet].label, xl: XL_LABEL };

export function textMarker(variants: TextVariants, device: string): Marker & { text: string } {
  const own = variants.devices.find((d) => VARIANT_LABELS[d.device] === device);
  if (own) {
    return { kind: Mark.Override, title: `Override for ${device} · click to remove`, ranges: [], text: own.text };
  }
  const elsewhere = device === DESKTOP_LABEL ? variants.devices.map((d) => VARIANT_LABELS[d.device]) : [];

  return { kind: elsewhere.length ? Mark.Elsewhere : Mark.None, title: elsewhere.length ? `Overridden on ${elsewhere.join(', ')}` : '', ranges: [], text: variants.base };
}
