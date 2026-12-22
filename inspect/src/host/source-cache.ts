import { readFile, stat } from 'node:fs/promises';

const DEFAULT_MAX_BYTES = 48 * 1024 * 1024;

type Entry = { mtimeMs: number; size: number; text: string };

type Deps = { maxBytes?: number; readText?: (path: string) => Promise<string> };

export function sourceCache({ maxBytes = DEFAULT_MAX_BYTES, readText = (path) => readFile(path, 'utf8') }: Deps = {}) {
  const held = new Map<string, Entry>();
  let bytes = 0;
  let version = 0;

  function drop(path: string) {
    const entry = held.get(path);
    if (!entry) {
      return;
    }
    bytes -= entry.text.length;
    held.delete(path);
    version += 1;
  }

  function keep(path: string, entry: Entry) {
    drop(path);
    held.set(path, entry);
    bytes += entry.text.length;
    for (const [oldest] of held) {
      if (bytes <= maxBytes || oldest === path) {
        break;
      }
      bytes -= held.get(oldest)!.text.length;
      held.delete(oldest);
    }
  }

  async function read(path: string): Promise<string | null> {
    const info = await stat(path).catch(() => null);
    if (!info) {
      drop(path);

      return null;
    }
    const entry = held.get(path);
    if (entry && entry.mtimeMs === info.mtimeMs && entry.size === info.size) {
      return entry.text;
    }
    const text = await readText(path).catch(() => null);
    if (text === null) {
      return null;
    }
    keep(path, { mtimeMs: info.mtimeMs, size: info.size, text });
    version += 1;

    return text;
  }

  return { read, drop, version: () => version };
}
