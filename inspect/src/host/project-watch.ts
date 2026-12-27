import { existsSync, readdirSync, statSync, watch as nodeWatch } from 'node:fs';
import { dirname, join } from 'node:path';
import { isCrowded } from './crowded';
import { DATA_WATCHED, IGNORED, WATCHED, relativeOf } from './file-watch';
import { scanProject } from './project-scan';

export type Batch = { structure: string[]; content: string[] };

type Options = { debounceMs?: number };

const DEFAULT_DEBOUNCE_MS = 200;
const DATA_QUIET_MS = 80;
const DATA_MAX_WAIT_MS = 500;
const JUST_REPLACED_MS = 2000;

function replacedIn(root: string, folder: string): string[] {
  const fresh = (full: string) => Date.now() - (statSync(full, { throwIfNoEntry: false })?.mtimeMs ?? 0) < JUST_REPLACED_MS;

  try {
    return readdirSync(folder).filter((name) => fresh(join(folder, name))).map((name) => relativeOf(root, join(folder, name)));
  } catch {
    return [];
  }
}

export function watchProject(root: string, onBatch: (batch: Batch) => void, { debounceMs = DEFAULT_DEBOUNCE_MS }: Options = {}) {
  const structure = new Set<string>();
  const content = new Set<string>();
  const known = new Set<string>();
  const data = new Set<string>();
  const passing = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dataTimer: ReturnType<typeof setTimeout> | null = null;
  let dataSince = 0;

  void scanProject(root, Infinity).then(({ sheets, sources }) => [...sheets, ...sources].forEach((full) => known.add(relativeOf(root, full))));

  function flush() {
    timer = null;
    const gone = [...passing].filter((path) => !existsSync(join(root, path)));
    passing.clear();
    const folders = new Set(gone.map((path) => join(root, dirname(path))));
    const replaced = [...folders].flatMap((folder) => replacedIn(root, folder));
    replaced.filter(WATCHED).forEach(note);
    replaced.filter(DATA_WATCHED).forEach(heardData);
    if (structure.size + content.size === 0) {
      return;
    }
    const batch = { structure: [...structure], content: [...content].filter((path) => !structure.has(path)) };
    structure.clear();
    content.clear();
    onBatch(batch);
  }

  function flushData() {
    dataTimer = null;
    const files = [...data];
    data.clear();
    onBatch({ structure: files, content: [] });
  }

  function heardData(path: string) {
    data.add(path);
    dataTimer && clearTimeout(dataTimer);
    dataSince ||= Date.now();
    const wait = Math.min(DATA_QUIET_MS, Math.max(0, dataSince + DATA_MAX_WAIT_MS - Date.now()));
    dataTimer = setTimeout(() => ((dataSince = 0), flushData()), wait);
  }

  function heard(_event: string, name: string | Buffer | null) {
    const path = name ? relativeOf(root, join(root, String(name))) : '';
    if (!path) {
      return;
    }
    if (WATCHED(path)) {
      note(path);
      timer ??= setTimeout(flush, debounceMs);

      return;
    }
    if (DATA_WATCHED(path)) {
      heardData(path);

      return;
    }
    if (IGNORED(path)) {
      return;
    }
    passing.add(path);
    timer ??= setTimeout(flush, debounceMs);
  }

  function note(path: string) {
    const exists = existsSync(join(root, path));
    const edited = exists && known.has(path);
    if (exists) {
      known.add(path);
    } else {
      known.delete(path);
    }
    (edited ? content : structure).add(path);
  }

  let handle: ReturnType<typeof nodeWatch> | null = null;
  try {
    handle = nodeWatch(root, { recursive: !isCrowded(root), persistent: false }, heard);
    handle.on('error', () => undefined);
  } catch {
    handle = null;
  }

  return {
    dispose() {
      handle?.close();
      handle = null;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      dataTimer && clearTimeout(dataTimer);
      dataTimer = null;
    }
  };
}
