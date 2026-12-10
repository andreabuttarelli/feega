import { offsetOf, type LiveAt } from './class-patch';
import type { ReadFile } from './files';
import type { TextWritten } from './literal-text';
import { attributesOf, tagNameAt } from './open-tag';
import { UNTRACKED_ELEMENT } from './refusal';

export type ImportedImage = { binding: string; specifier: string };

const IMAGE_FILE = /\.(?:png|jpe?g|gif|webp|avif|svg)(?:\?[^'"]*)?$/i;
const BINDING = /^\s*([A-Za-z_$][\w$]*)\s*$/;
const BOUND_PREFIX = /^(?::|v-bind:)/;
const QUERY_START = '?';

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const importPattern = (binding: string) => new RegExp(`(import\\s+${escaped(binding)}\\s+from\\s+)(['"])([^'"]+)\\2`);

function bindingOf(text: string, start: number): string | null {
  const src = attributesOf(text, start).find((a) => a.name.replace(BOUND_PREFIX, '') === 'src');
  if (!src?.value) {
    return null;
  }
  const bound = src.delimiter === '{' || BOUND_PREFIX.test(src.name);
  return bound ? (BINDING.exec(src.value)?.[1] ?? null) : null;
}

const assetImport = (text: string, binding: string) => {
  const found = importPattern(binding).exec(text);
  return found && IMAGE_FILE.test(found[3]) ? found : null;
};

async function locate(read: ReadFile, at: LiveAt) {
  const text = await read(at.file);
  const start = text === null ? -1 : offsetOf(text, at);
  if (text === null || start < 0 || text[start] !== '<' || !tagNameAt(text, start)) {
    return null;
  }
  const binding = bindingOf(text, start);
  const found = binding && assetImport(text, binding);
  return binding && found ? { text, binding, found } : null;
}

export async function importedImage(read: ReadFile, at: LiveAt): Promise<ImportedImage | null> {
  const hit = await locate(read, at);
  return hit ? { binding: hit.binding, specifier: hit.found[3] } : null;
}

const withQuery = (specifier: string, from: string) => (from.includes(QUERY_START) && !specifier.includes(QUERY_START) ? specifier + from.slice(from.indexOf(QUERY_START)) : specifier);

export async function importedImageWrite(read: ReadFile, at: LiveAt, specifier: string): Promise<TextWritten> {
  const hit = await locate(read, at);
  if (!hit) {
    return { ok: false, reason: `${at.file}:${at.line}: ${UNTRACKED_ELEMENT}`, at };
  }
  const { text, found } = hit;
  const swapped = found[1] + found[2] + withQuery(specifier, found[3]) + found[2];
  const after = text.slice(0, found.index) + swapped + text.slice(found.index + found[0].length);
  return { ok: true, change: { path: at.file, before: text, after } };
}
