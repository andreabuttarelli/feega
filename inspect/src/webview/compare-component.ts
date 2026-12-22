import { mountUrlOf } from './component-mount';

export type CompareVariant = { label: string; props: Record<string, unknown> };

export type ComponentCompare = { file: string; name: string; props: Record<string, unknown>; variants: CompareVariant[] };

const LIVE_PARAM = 'live';

function liveUrlOf(url: string): string {
  const live = new URL(url);
  live.searchParams.set(LIVE_PARAM, '1');

  return live.toString();
}

export const componentUrlOf = (base: string | null | undefined, component: ComponentCompare, props: Record<string, unknown>): string => (base ? liveUrlOf(mountUrlOf(base, component, props)) : '');

export const inScope = <File extends { path: string }>(files: File[], scopes: string[][]): File[] => {
  const kept = new Set(scopes.flat());

  return files.filter((file) => kept.has(file.path));
};

export const missingOn = (scope: string[] | undefined): boolean => scope !== undefined && scope.length === 0;
