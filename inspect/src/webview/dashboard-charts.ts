import { ChartStyle } from '../host/data/dashboard-spec';

export type Seriesed = { name: string; values: number[] };
export type Frame = { w: number; h: number; left: number; right: number; top: number; floor: number; step: number; xs: number[]; max: number; yOf: (value: number) => number; ticks: { y: number; text: string }[] };
export type Bar = { x: number; y: number; w: number; h: number; series: number; index: number; value: number };
export type Arc = { d: string; share: number; label: string; value: number; colour: string };

export const BOX = { w: 720, h: 260, left: 48, right: 12, top: 12, bottom: 28 };

const Y_TICKS = 4;
const MAX_LABELS = 8;
const LABEL_WIDTH_PX = 64;
const BAR_FILL = 0.64;
const GROUP_FILL = 0.8;
const THOUSAND = 1000;
const MILLION = 1_000_000;
const PERCENT = 100;
const FULL_TURN = Math.PI * 2;

const PALETTE = [
  'var(--ui-accent)',
  'var(--ui-orange, #ff6a1a)',
  'color-mix(in srgb, var(--ui-accent) 55%, var(--ui-panel))',
  'color-mix(in srgb, var(--ui-orange, #ff6a1a) 55%, var(--ui-panel))',
  'color-mix(in srgb, var(--ui-accent) 30%, var(--ui-panel))',
  'color-mix(in srgb, var(--ui-orange, #ff6a1a) 30%, var(--ui-panel))'
];

export const seriesColour = (index: number) => PALETTE[index % PALETTE.length];

export function niceMax(value: number): number {
  if (value <= 0) {
    return 1;
  }
  const power = 10 ** Math.floor(Math.log10(value));
  const unit = value / power;
  const step = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10;

  return step * power;
}

const trimmed = (value: number) => String(Math.round(value * 10) / 10).replace(/\.0$/, '');

export function compact(value: number): string {
  if (Math.abs(value) >= MILLION) {
    return `${trimmed(value / MILLION)}M`;
  }

  return Math.abs(value) >= THOUSAND ? `${value >= 10 * THOUSAND ? Math.round(value / THOUSAND) : trimmed(value / THOUSAND)}k` : trimmed(value);
}

export type ChartSize = { w: number; h: number };

export function frameOf(count: number, top: number, size: ChartSize = BOX): Frame {
  const max = niceMax(top);
  const plotW = size.w - BOX.left - BOX.right;
  const floor = size.h - BOX.bottom;
  const inner = floor - BOX.top;
  const step = plotW / Math.max(1, count);
  const yOf = (value: number) => BOX.top + (1 - value / max) * inner;

  return {
    w: size.w,
    h: size.h,
    left: BOX.left,
    right: BOX.right,
    top: BOX.top,
    floor,
    step,
    max,
    xs: Array.from({ length: count }, (_, i) => BOX.left + step * (i + 0.5)),
    yOf,
    ticks: Array.from({ length: Y_TICKS + 1 }, (_, i) => ({ y: BOX.top + (i / Y_TICKS) * inner, text: compact(max * (1 - i / Y_TICKS)) }))
  };
}

export const lineOf = (values: number[], frame: Frame): string => values.map((value, i) => `${i ? 'L' : 'M'}${frame.xs[i]},${frame.yOf(value)}`).join(' ');

export function areaOf(values: number[], frame: Frame, below?: number[]): string {
  const top = values.map((value, i) => `${i ? 'L' : 'M'}${frame.xs[i]},${frame.yOf(value)}`);
  const base = values.map((_, i) => `L${frame.xs[values.length - 1 - i]},${below ? frame.yOf(below[values.length - 1 - i]) : frame.floor}`);

  return `${top.join(' ')} ${base.join(' ')} Z`;
}

export function sparkOf(values: number[], w: number, h: number): string {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = values.length > 1 ? w / (values.length - 1) : 0;

  return values.map((value, i) => `${i ? 'L' : 'M'}${i * step},${high === low ? h / 2 : h - ((value - low) / (high - low)) * h}`).join(' ');
}

export enum ChartReading {
  AsGiven = 'as-given',
  Ranked = 'ranked'
}

export const rankedAt = <Each extends Seriesed>(series: Each[], index: number): Each[] => [...series].sort((a, b) => b.values[index]! - a.values[index]!);

export function loneIndex(series: Seriesed[]): number | null {
  const used = new Set(series.flatMap(({ values }) => values.flatMap((value, i) => (value ? [i] : []))));

  return used.size === 1 ? [...used][0]! : null;
}

export function barsOf(series: Seriesed[], style: ChartStyle, frame: Frame): Bar[] {
  const count = series[0]?.values.length ?? 0;
  const bars: Bar[] = [];
  for (let index = 0; index < count; index++) {
    let stacked = 0;
    series.forEach((one, s) => {
      const value = one.values[index];
      if (style === ChartStyle.Stacked) {
        const w = frame.step * BAR_FILL;
        bars.push({ x: frame.xs[index] - w / 2, y: frame.yOf(stacked + value), w, h: frame.yOf(stacked) - frame.yOf(stacked + value), series: s, index, value });
        stacked += value;

        return;
      }
      const group = style === ChartStyle.Grouped ? series.length : 1;
      const w = (frame.step * (group > 1 ? GROUP_FILL : BAR_FILL)) / group;
      const left = frame.xs[index] - (w * group) / 2;
      bars.push({ x: left + w * (group > 1 ? s : 0), y: frame.yOf(value), w, h: frame.floor - frame.yOf(value), series: s, index, value });
    });
  }

  return bars;
}

export function peakOf(series: Seriesed[], style: ChartStyle): number {
  if (style === ChartStyle.Stacked) {
    return Math.max(0, ...(series[0]?.values ?? []).map((_, i) => series.reduce((total, one) => total + one.values[i], 0)));
  }

  return Math.max(0, ...series.flatMap((one) => one.values));
}

export function arcsOf(slices: { label: string; value: number }[], radius: number, inner: number): Arc[] {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (total <= 0) {
    return [];
  }
  let from = -Math.PI / 2;

  return slices.map((slice, index) => {
    const sweep = Math.min((slice.value / total) * FULL_TURN, FULL_TURN - 0.0001);
    const to = from + sweep;
    const big = sweep > Math.PI ? 1 : 0;
    const point = (r: number, angle: number) => `${radius + r * Math.cos(angle)},${radius + r * Math.sin(angle)}`;
    const d = `M${point(radius, from)} A${radius},${radius} 0 ${big} 1 ${point(radius, to)} L${point(inner, to)} A${inner},${inner} 0 ${big} 0 ${point(inner, from)} Z`;
    from = to;

    return { d, share: Math.round((slice.value / total) * PERCENT), label: slice.label, value: slice.value, colour: seriesColour(index) };
  });
}

export function shownTicks(count: number, width?: number): number[] {
  const fits = width === undefined ? MAX_LABELS : Math.max(2, Math.floor(width / LABEL_WIDTH_PX));
  const every = Math.ceil(count / fits);

  return Array.from({ length: count }, (_, i) => i).filter((i) => i % every === 0);
}
