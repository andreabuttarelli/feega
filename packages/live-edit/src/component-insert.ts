import { AddPlace, addMarkup, lineCol } from './add-node';
import { offsetOf, type LiveAt } from './class-patch';
import type { ReadFile } from './files';
import { TARGETS, layoutOf, withImport } from './library-insert';
import type { Structured } from './move-into';

export type PlacedComponent = { file: string; name: string };

const UNION_PROP = /(\w+)\?:\s*(["'][^"']*["'](?:\s*\|\s*["'][^"']*["'])*)/g;
const FILE_EXTENSION = /\.[a-z]+$/;

const defaultsOf = (text: string): string[] =>
  [...text.matchAll(UNION_PROP)].flatMap(([, key]) => {
    const value = new RegExp(`\\b${key} = (["'])([^"']*)\\1`).exec(text)?.[2];

    return value === undefined ? [] : [`${key}="${value}"`];
  });

export async function componentInsert(read: ReadFile, at: LiveAt, place: AddPlace, { file, name }: PlacedComponent): Promise<Structured> {
  const layout = layoutOf(await read('package.json'));
  const target = layout && TARGETS[layout];
  if (!target || !target.hosts.some((host) => at.file.endsWith(host))) {
    return { ok: false, reason: `${at.file}: a component cannot be placed in this file`, at };
  }
  const text = await read(file);
  if (text === null) {
    return { ok: false, reason: `${file} could not be read`, at };
  }
  const tag = `<${[name, ...defaultsOf(text)].join(' ')} />`;
  const used = await addMarkup(read, at, tag, place);
  if (!used.ok) {
    return used;
  }
  const usage = used.changes[0];
  const spec = target.importFrom(at.file, file.replace(FILE_EXTENSION, '')) + target.suffix;
  const imported = withImport(at.file, usage.after, target.statement(name, spec), spec);
  const start = offsetOf(usage.after, used.selected!);
  const shift = imported.at >= 0 && imported.at <= start ? imported.text.length - usage.after.length : 0;

  return { ok: true, changes: [{ path: at.file, before: usage.before, after: imported.text }], selected: { file: at.file, ...lineCol(imported.text, start + shift) } };
}
