import { isOnMachine } from './project-paths';

export type WireFile = { path: string; deleted: true } | { path: string; mode: string; base64: string };

export type SnapshotBody = { project: string; place: string; base: string; files: WireFile[] };

export enum Problem {
  Shape = 'invalid_snapshot',
  Path = 'invalid_path',
  TooMany = 'too_many_files',
  TooBig = 'too_big'
}

export const MAX_FILES = 2000;
export const MAX_BASE64_CHARS = 40_000_000;

const FILE_MODES = ['100644', '100755'];
const SHA = /^[0-9a-f]{40}$/;
const UNSAFE_PATH = /(^|\/)(\.\.?|\.git)(\/|$)|^\/|\\|\0/;

export const isSafePath = (path: string): boolean => path.length > 0 && !UNSAFE_PATH.test(path) && !isOnMachine(path);

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

function fileOf(raw: unknown): WireFile | null {
  const file = raw as Record<string, unknown> | null;
  if (!file || !isText(file.path)) {
    return null;
  }
  if (file.deleted === true) {
    return { path: file.path, deleted: true };
  }

  return typeof file.base64 === 'string' && typeof file.mode === 'string' && FILE_MODES.includes(file.mode) ? { path: file.path, mode: file.mode, base64: file.base64 } : null;
}

export function parseSnapshot(raw: unknown): SnapshotBody | Problem {
  const body = raw as Record<string, unknown> | null;
  if (!body || !isText(body.project) || !isText(body.place) || typeof body.base !== 'string' || !SHA.test(body.base) || !Array.isArray(body.files)) {
    return Problem.Shape;
  }
  if (body.files.length > MAX_FILES) {
    return Problem.TooMany;
  }

  const files = body.files.map(fileOf);
  if (files.some((file) => file === null)) {
    return Problem.Shape;
  }

  const found = files as WireFile[];
  if (found.some((file) => !isSafePath(file.path))) {
    return Problem.Path;
  }
  if (found.reduce((sum, file) => sum + ('base64' in file ? file.base64.length : 0), 0) > MAX_BASE64_CHARS) {
    return Problem.TooBig;
  }

  return { project: body.project, place: body.place, base: body.base, files: found };
}
