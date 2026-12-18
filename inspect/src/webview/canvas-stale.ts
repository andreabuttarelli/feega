import type { ComponentRow } from '../host/component-list';
import { pageOfFile } from '../host/page-route';
import type { CanvasFrame } from './canvas-layout';
import { keyOfComponent } from './components';

const sharesFiles = (files: string[]) => files.some((file) => pageOfFile(file) === null);

export function pageKeysOf(frames: CanvasFrame[], files: string[]): string[] {
  const routes = new Set(files.flatMap((file) => pageOfFile(file)?.route ?? []));

  return frames.filter((frame) => sharesFiles(files) || routes.has(frame.route)).map((frame) => frame.key);
}

export const componentKeysOf = (rows: ComponentRow[], files: string[]): string[] => rows.filter((row) => files.includes(row.file)).map(keyOfComponent);

const routeOfKey = (key: string) => key.slice(0, key.lastIndexOf('::'));

export function changedPictures(keys: string[], files: string[]): string[] {
  const routes = new Set(files.flatMap((file) => pageOfFile(file)?.route ?? []));

  return keys.filter((key) => sharesFiles(files) || routes.has(routeOfKey(key)));
}

export function forgetPages(store: Map<string, unknown>, files: string[]) {
  changedPictures([...store.keys()], files).forEach((key) => store.delete(key));
}
