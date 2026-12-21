import { mkdir, readdir, readFile, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { slugify } from '../../../../packages/md-collections/src/entries';
import { bodyOf, fieldsOf, isOpaque, removeField, setField, withBody } from '../../../../packages/md-collections/src/frontmatter';
import type { Cell, Row } from './data-model';
import { FnOp } from './fn-spec';
import { globOf } from './markdown-glob';
import { BlockSourceKind, isRecord } from './spec-kit';

export { globOf };
export type MdSource = { kind: BlockSourceKind.Markdown; glob: string; body?: boolean };
export type MdAction = { kind: BlockSourceKind.Markdown; op: FnOp; glob: string; args: unknown[] };

const SLUG = /^[A-Za-z0-9][\w.-]*$/;
const KEY = /^[A-Za-z_][\w-]*$/;
const REMOVED_DIR = '.removed';
const BODY = 'body';
const SLUG_COLUMN = 'slug';
const EMPTY_FILE = '---\n---\n\n';

const REFUSED = {
  glob: (glob: string) => `The glob "${glob}" must be a folder inside the project and a file pattern, such as content/posts/*.md`,
  slug: (slug: unknown) => `"${String(slug)}" is not a file name inside the folder`,
  outside: (name: string) => `${name} is outside the project`,
  value: (key: string) => `"${key}" must be a single value`,
  key: (key: string) => `"${key}" is not a name a frontmatter key can have`,
  missing: (slug: string) => `No file for "${slug}"`,
  exists: (slug: string) => `A file for "${slug}" already exists`
};

const isScalar = (value: unknown): value is string | number | boolean | null => value === null || ['string', 'number', 'boolean'].includes(typeof value);

const cellOf = (value: unknown): Cell => (isScalar(value) ? value : Array.isArray(value) ? value.filter(isScalar).join(', ') : null);

function partsOf(glob: string) {
  const found = globOf(glob);
  if (!found) {
    throw new Error(REFUSED.glob(glob));
  }

  return found;
}

function patchOf(given: unknown): Record<string, unknown> {
  if (!isRecord(given)) {
    throw new Error(REFUSED.value('change'));
  }
  const nested = Object.entries(given).find(([, value]) => !isScalar(value));
  if (nested) {
    throw new Error(REFUSED.value(nested[0]));
  }
  const stray = Object.keys(given).find((key) => key !== BODY && key !== SLUG_COLUMN && !KEY.test(key));
  if (stray) {
    throw new Error(REFUSED.key(stray));
  }

  return given;
}

const apply = (text: string, patch: Record<string, unknown>): string =>
  Object.entries(patch).reduce((current, [key, value]) => {
    if (key === BODY) {
      return withBody(current, String(value ?? ''));
    }

    return value === null ? removeField(current, key) : setField(current, key, value as string | number | boolean);
  }, text);

export function mdFiles(root: string) {
  async function inside(path: string): Promise<void> {
    const real = await realpath(path).catch(() => null);
    const top = await realpath(root);
    if (real !== null && real !== top && !real.startsWith(top + sep)) {
      throw new Error(REFUSED.outside(path.slice(root.length + 1)));
    }
  }

  async function folder(dir: string, create: boolean): Promise<string> {
    const path = join(root, dir);
    create && (await mkdir(path, { recursive: true }));
    await inside(path);

    return path;
  }

  function nameOf(slug: unknown): string {
    if (typeof slug !== 'string' || !SLUG.test(slug) || slug.includes('..')) {
      throw new Error(REFUSED.slug(slug));
    }

    return slug;
  }

  async function read({ glob, body }: MdSource): Promise<Row[]> {
    const { dir, ext } = partsOf(glob);
    const path = await folder(dir, false);
    const names = (await readdir(path).catch(() => [] as string[])).filter((name) => name.endsWith(ext) && !name.startsWith('.')).sort();
    const rows: Row[] = [];

    for (const name of names) {
      const file = join(path, name);
      const found = await stat(file).catch(() => null);
      const safe = await inside(file).then(() => true, () => false);
      if (!found?.isFile() || !safe) {
        continue;
      }
      const text = await readFile(file, 'utf8');
      const fields = Object.fromEntries(Object.entries(fieldsOf(text)).filter(([, value]) => !isOpaque(value)).map(([key, value]) => [key, cellOf(value)]));
      rows.push({ [SLUG_COLUMN]: name.slice(0, -ext.length), ...fields, ...(body && { [BODY]: bodyOf(text) }) });
    }

    return rows;
  }

  async function existing(action: MdAction, key: unknown) {
    const { dir, ext } = partsOf(action.glob);
    const slug = nameOf(isRecord(key) ? key[SLUG_COLUMN] : undefined);
    const path = await folder(dir, false);
    const file = join(path, `${slug}${ext}`);
    const found = await stat(file).catch(() => null);
    if (!found?.isFile()) {
      throw new Error(REFUSED.missing(slug));
    }
    await inside(file);

    return { path, file, slug, ext };
  }

  async function update(action: MdAction) {
    const [key, given] = action.args;
    const patch = patchOf(given);
    const { file, slug } = await existing(action, key);
    await writeFile(file, apply(await readFile(file, 'utf8'), patch));

    return { updated: slug };
  }

  async function create(action: MdAction) {
    const { slug, ...fields } = patchOf(action.args[0]);
    const { dir, ext } = partsOf(action.glob);
    const name = nameOf(slug ?? slugify(String(fields.title ?? fields.name ?? 'untitled')));
    const path = await folder(dir, true);
    const file = join(path, `${name}${ext}`);
    if (await stat(file).catch(() => null)) {
      throw new Error(REFUSED.exists(name));
    }
    await writeFile(file, apply(EMPTY_FILE, fields));

    return { created: name };
  }

  async function remove(action: MdAction) {
    const { path, file, slug, ext } = await existing(action, action.args[0]);
    const bin = join(path, REMOVED_DIR);
    await mkdir(bin, { recursive: true });
    const taken = await stat(join(bin, `${slug}${ext}`)).catch(() => null);
    await rename(file, join(bin, `${slug}${taken ? `-${Date.now()}` : ''}${ext}`));

    return { removed: slug };
  }

  const OPS: Record<FnOp, (action: MdAction) => Promise<unknown>> = { [FnOp.Update]: update, [FnOp.Create]: create, [FnOp.Remove]: remove };

  return { read, run: (action: MdAction) => OPS[action.op](action) };
}
