import { ALL_SIZES, Direction, activeAt, overriddenAt, rangeName, rangeOf, type Breakpoint, type Breakpoints, type Range } from '@feega/live-edit/breakpoints';
import { CLASS_RULE, LiveProp, Side, familyRule, type ClassRule, type StyleProp } from '@feega/live-edit/live-fields';
import type { Row } from './controls';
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

export function rowOverrides(row: Row, classes: string, set: Breakpoints): string[] {
  const { rule, side } = ruleOf(row);
  return rule ? overriddenAt(set, classes, (utility) => rule.owns(utility, side)) : [];
}

export const overrideTitle = (names: string[], set: Breakpoints): string =>
  `Overridden at ${names.map((n) => reach(set, pointOf(set, n)!)).join(', ')}`;
