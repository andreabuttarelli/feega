import { DEFAULT_THEME, ThemeKind, type Apply, type Theme } from '@feega/live-edit/themes';
import type { LayerNode, Pick, Source } from '../messages';
import type { PropValue } from './prop-controls';

export enum View {
  Page = 'page',
  Focus = 'focus'
}

export type FocusUsage = { at: Source; which: { index: number; count: number } };

export type Focus = { name: string; source: Source; index: number; usage: FocusUsage | null; alone?: true; props?: Record<string, PropValue> };

type Row = Omit<LayerNode, 'tag' | 'display' | 'direction' | 'position' | 'children'>;

export enum FocusKey {
  Enter = 'enter'
}

export enum SnapshotReason {
  Turbopack = 'turbopack',
  MountError = 'mount_error',
  NoAdapter = 'no_adapter',
  Timeout = 'timeout',
  UnsupportedFramework = 'unsupported_framework'
}

const MOUNT_ERROR_DEFAULT = 'Static copy: this component cannot run on its own';

const MOUNT_ERROR_NOTICE: Record<string, string> = {
  provider: 'Snapshot: needs a provider or context',
  not_exported: 'Snapshot: the component is not exported',
  load: 'Snapshot: its module failed to load'
};

const NOTICE: Record<SnapshotReason, (detail?: string) => string> = {
  [SnapshotReason.Turbopack]: () => 'Snapshot: Turbopack cannot mount components',
  [SnapshotReason.MountError]: (detail) => MOUNT_ERROR_NOTICE[detail ?? ''] ?? MOUNT_ERROR_DEFAULT,
  [SnapshotReason.NoAdapter]: () => 'Snapshot: the dev server has no Feega mount page',
  [SnapshotReason.Timeout]: () => 'Snapshot: it rendered nothing in time',
  [SnapshotReason.UnsupportedFramework]: () => 'Snapshot: this framework cannot mount alone'
};

export const snapshotNoticeOf = (reason: string | null | undefined, detail?: string): string | null => NOTICE[reason as SnapshotReason]?.(detail) ?? null;

const FOCUS_LETTER = 'f';

const nameOfFile = (file: string) => file.split('/').pop()!.replace(/\.[^.]+$/, '');

export const focusOf = (pick: Pick): Focus | null => (pick.component ? { name: nameOfFile(pick.source.file), source: pick.source, index: pick.instanceIndex, usage: { at: pick.component, which: pick.usage } } : null);

export function rowFocus(node: Row): Focus | null {
  if (!node.component || !node.source) {
    return null;
  }
  return { name: node.name, source: node.source, index: node.instance, usage: null };
}

export function focusKeyOf(key: string, state: { open: boolean; available: boolean }): FocusKey | null {
  return !state.open && key.toLowerCase() === FOCUS_LETTER && state.available ? FocusKey.Enter : null;
}

export enum Scheme {
  Light = 'light',
  Dark = 'dark',
  Device = 'device'
}

const DARK_THEME = /dark/i;

const isDarkTheme = (theme: Theme) => DARK_THEME.test(theme.name);

const waysOf = (theme: Theme): Apply[] => [theme.apply, ...(theme.also ?? [])];

export const allWaysOf = (themes: Theme[]): Apply[] => themes.flatMap(waysOf);

const emulated = (scheme: Scheme): Apply => ({ kind: ThemeKind.Media, target: 'html', value: scheme });

const darkThemeOf = (themes: Theme[]): string | null => themes.find(isDarkTheme)?.name ?? null;

const darkWaysOf = (themes: Theme[]): Apply[] => themes.filter(isDarkTheme).flatMap(waysOf).filter((apply) => apply.kind !== ThemeKind.Media);

type SchemeBehaviour = { theme: (themes: Theme[]) => string | null; applies: (themes: Theme[]) => Apply[]; canvas: Scheme | null };

const SCHEMES: Record<Scheme, SchemeBehaviour> = {
  [Scheme.Light]: { theme: () => DEFAULT_THEME, applies: () => [emulated(Scheme.Light)], canvas: Scheme.Light },
  [Scheme.Dark]: { theme: darkThemeOf, applies: (themes) => [emulated(Scheme.Dark), ...darkWaysOf(themes)], canvas: Scheme.Dark },
  [Scheme.Device]: { theme: () => DEFAULT_THEME, applies: () => [], canvas: null }
};

export const themeOfScheme = (themes: Theme[], scheme: Scheme): string | null => SCHEMES[scheme].theme(themes);

export const schemeAppliesOf = (themes: Theme[], scheme: Scheme): Apply[] => SCHEMES[scheme].applies(themes);

export const canvasSchemeOf = (scheme: Scheme | null): Scheme | null => (scheme ? SCHEMES[scheme].canvas : null);

export const schemeOf = (themes: Theme[], active: string): Scheme => (DARK_THEME.test(active) && themes.some((theme) => theme.name === active) ? Scheme.Dark : Scheme.Device);

export const extraThemesOf = (themes: Theme[]): Theme[] => themes.filter((theme) => theme.name !== DEFAULT_THEME && !isDarkTheme(theme));

export const shownSchemeOf = (themes: Theme[], chosen: Scheme | null, active: string): Scheme | null => {
  if (chosen) {
    return chosen;
  }
  return extraThemesOf(themes).some((theme) => theme.name === active) ? null : schemeOf(themes, active);
};

export const appliesOf = (themes: Theme[], name: string): Apply[] => {
  const found = themes.find((theme) => theme.name === name);
  return found && found.apply.kind !== ThemeKind.Default ? waysOf(found) : [];
};

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;
export const REAL_SIZE = 1;
const ZOOM_STEP = 0.25;
const WHEEL_SPEED = 0.01;

export const stepZoom = (zoom: number, direction: 1 | -1): number => Math.min(Math.max(zoom + direction * ZOOM_STEP, MIN_ZOOM), MAX_ZOOM);

export const wheelFactor = (deltaY: number): number => Math.exp(-deltaY * WHEEL_SPEED);

export enum RootPick {
  Idle = 'idle',
  Entering = 'entering',
  Mounted = 'mounted'
}
