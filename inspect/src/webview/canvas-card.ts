import { paintValue } from './css-value';
import type { CellSize } from './canvas-layout';

export enum CardState {
  Loading = 'loading',
  Waiting = 'waiting',
  Failed = 'failed',
  Unanswered = 'unanswered'
}

export enum Badge {
  Code = 'from code',
  Edited = 'edited',
  Edge = 'edge',
  Sample = 'sample'
}

export type Control = { name: string; kind: string; required?: boolean; options?: unknown[]; default?: unknown };

export type Controls = Control[] | null;

export type MountStatus = { kind: 'ready'; size: CellSize | null; props: Record<string, unknown>; controls: Controls; natural?: CellSize; cells?: unknown; rev?: string; backdrop?: string } | { kind: 'failed'; reason: string } | { kind: 'controls'; controls: Controls };

export const MOUNT_STATUS = 'feega:mount:status';
export const MOUNT_CONTROLS = 'feega:mount:controls';
export const REASON_MAX = 160;
const NO_REASON = 'The component could not render here';
const READY = 'ready';
const FAILED = 'failed';

export function reasonOf(raw: unknown): string {
  const line = String(raw ?? '').split('\n')[0].trim();

  return line === '' ? NO_REASON : line.length > REASON_MAX ? `${line.slice(0, REASON_MAX)}…` : line;
}

const sizeOf = (size: { width?: number; height?: number } | undefined): CellSize | null => (size && size.width && size.height ? { width: size.width, height: size.height } : null);

const naturalOf = (size: { width?: unknown; height?: unknown } | undefined): CellSize | null => (typeof size?.width === 'number' && typeof size?.height === 'number' ? { width: size.width, height: size.height } : null);

const backdropOf = (colour: unknown): string => (typeof colour === 'string' ? paintValue(colour) : '');

export function statusOf(data: { type?: string; status?: string; reason?: string; size?: { width?: number; height?: number }; props?: Record<string, unknown>; controls?: Controls; natural?: { width?: unknown; height?: unknown }; cells?: unknown; rev?: string; backdrop?: string } | null): MountStatus | null {
  if (data?.type === MOUNT_CONTROLS) {
    return { kind: 'controls', controls: data.controls ?? null };
  }
  if (data?.type !== MOUNT_STATUS) {
    return null;
  }
  if (data.status === READY) {
    return { kind: 'ready', size: sizeOf(data.size), props: data.props ?? {}, controls: data.controls ?? null, ...(naturalOf(data.natural) ? { natural: naturalOf(data.natural)! } : {}), ...(data.cells !== undefined && { cells: data.cells }), ...(data.rev !== undefined && { rev: data.rev }), ...(backdropOf(data.backdrop) && { backdrop: backdropOf(data.backdrop) }) };
  }

  return data.status === FAILED ? { kind: 'failed', reason: reasonOf(data.reason) } : null;
}

export const FAILED_TEXT = 'Needs props';
export const NOTHING_TEXT = 'Nothing to show';
export const RENDERED_NOTHING = 'It rendered nothing';

export const failedTextOf = (reason: string): string => (reason === RENDERED_NOTHING ? NOTHING_TEXT : FAILED_TEXT);
