import { ToHost, type Pick } from '../messages';
import type { VariantAxis } from '@feega/live-edit/variant-axes';
import { sourceText } from './page-bridge';
import { heard } from './variants-motion-state.svelte';
import { rowsOf, writeOf, type VariantRow } from './variants-section';

export type VariantView = { rows: VariantRow[]; axes: VariantAxis[]; editAt: Pick['source'] | null };

const EMPTY: VariantView = { rows: [], axes: [], editAt: null };

export const componentNameOf = (file: string): string =>
  (file.split('/').pop() ?? file)
    .replace(/\.[^.]+$/, '')
    .split(/[-_.]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');

export const askOf = (pick: Pick | null) => (pick?.component ? { component: pick.source.file, usage: sourceText(pick.component), which: pick.usage } : null);

export function viewOf(pick: Pick | null): VariantView {
  const ask = askOf(pick);
  const data = heard.variants;
  if (!ask || !data || data.usage !== ask.usage) {
    return EMPTY;
  }
  return { rows: rowsOf(data.axes, data.values, data.dynamic, data.spread), axes: data.axes, editAt: data.editAt };
}

export function writeMessage(pick: Pick, view: VariantView, prop: string, option: string) {
  const ask = askOf(pick);
  const axis = view.axes.find((a) => a.prop === prop);
  return ask && axis ? { kind: ToHost.ApplyProps as const, ask: { ...ask, ...writeOf(axis, option) } } : null;
}

export function classSwap(axis: VariantAxis, current: string | null, option: string): { from: string; to: string } | null {
  const to = axis.classes[option];
  return to === undefined ? null : { from: current === null ? '' : (axis.classes[current] ?? ''), to };
}
